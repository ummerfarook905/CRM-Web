
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import axios from "axios";

import { api } from "../api/axios";
import type { Customer } from "../models/admin/Customer";

interface CustomerState {
  customers: Customer[];
  loading: boolean;
  updating: boolean;
  deleting: boolean;
  creating: boolean;
  error: string | null;
}

export interface UpdateCustomerDto {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  organizationName?: string;
}

interface UpdateCustomerPayload {
  id: string;
  changes: UpdateCustomerDto;
}

export interface DeleteCustomerResult {
  id: string;
  deleted: boolean;
  deactivated: boolean;
}

export interface CreateCustomerDto {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
}

const initialState: CustomerState = {
  customers: [],
  loading: false,
  updating: false,
  deleting: false,
  creating: false,
  error: null,
};

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    if (Array.isArray(message)) return message.join(", ");
    if (typeof message === "string") return message;

    return error.response
      ? "The customer request failed."
      : "Unable to connect to the server.";
  }

  return error instanceof Error
    ? error.message
    : "An unexpected error occurred.";
}

function describeResponseShape(value: unknown, depth = 0): unknown {
  if (value === null) return { type: "null" };
  if (Array.isArray(value)) {
    return {
      type: "array",
      length: value.length,
      ...(value.length && depth < 3 ? { firstItem: describeResponseShape(value[0], depth + 1) } : {}),
    };
  }
  if (typeof value !== "object") return { type: typeof value };

  const fields: Record<string, unknown> = {};
  for (const [key, fieldValue] of Object.entries(value as Record<string, unknown>)) {
    if (/token|authorization|password|secret|credential/i.test(key)) {
      fields[key] = "[redacted]";
    } else if (depth >= 3) {
      fields[key] = { type: Array.isArray(fieldValue) ? "array" : typeof fieldValue };
    } else {
      fields[key] = describeResponseShape(fieldValue, depth + 1);
    }
  }
  return { type: "object", fields };
}


interface ApiAddress {
  id?: string | number;
  locationName?: string | null;
  name?: string | null;
  address?: string | null;
  street?: string | null;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  pincode?: string | null;
  type?: string | null;
}

export interface CreateCustomerAddressPayload {
  customerId: string;
  locationName: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}

interface ApiCustomer {
  id?: string | number;
  customerId?: string | number;
  userId?: string;
  isActive?: boolean;
  status?: string;
  notes?: string | null;
  hasLoginAccount?: boolean;
  contactName?: string | null;
  customerName?: string | null;
  name?: string | null;
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  organizationName?: string | null;
  email?: string | null;
  phone?: string | null;
  companyName?: string | null;
  company?: string | { name?: string | null } | null;
  customer?: ApiCustomer | null;
  profile?: { firstName?: string | null; lastName?: string | null; name?: string | null; email?: string | null; phone?: string | null; isActive?: boolean } | null;
  user?: {
    firstName?: string | null;
    lastName?: string | null;
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    isActive?: boolean;
  } | null;
  addresses?: ApiAddress[] | null;
}

function mapApiCustomer(rawCustomer: ApiCustomer): Customer {
  const apiCustomer = rawCustomer.customer ?? rawCustomer;
  const user = apiCustomer.user ?? apiCustomer.profile;
  const text = (...values: unknown[]): string => {
    const value = values.find((candidate) =>
      typeof candidate === "string"
      && candidate.trim().length > 0
      && !["—", "–", "-", "n/a", "null", "undefined"].includes(candidate.trim().toLowerCase())
    );
    return typeof value === "string" ? value.trim() : "";
  };
  const name = [
    user?.firstName,
    user?.lastName,
  ]
    .filter(
      (part): part is string =>
        typeof part === "string" && part.trim().length > 0
    )
    .join(" ");

  const addresses = apiCustomer.addresses ?? [];

  const contactName = name || text(
    apiCustomer.fullName,
    apiCustomer.customerName,
    apiCustomer.name,
    apiCustomer.contactName,
    user?.name,
    user?.email,
    apiCustomer.email,
  ) || "Unknown Customer";
  const company = typeof apiCustomer.company === "string"
    ? apiCustomer.company
    : apiCustomer.company?.name;
  const id = String(apiCustomer.id ?? apiCustomer.customerId ?? "");
  return {
    id,
    ...(typeof apiCustomer.userId === "string" ? { userId: apiCustomer.userId } : {}),
    hasLoginAccount: apiCustomer.hasLoginAccount ?? Boolean(apiCustomer.userId),
    customerCode: `CUS-${id.slice(0, 8).toUpperCase() || "UNKNOWN"}`,
    name: contactName,
    company: text(apiCustomer.organizationName, apiCustomer.companyName, company) || contactName,
    organizationName: text(apiCustomer.organizationName, apiCustomer.companyName, company),
    email: text(user?.email, apiCustomer.email) || "—",
    phone: text(user?.phone, apiCustomer.phone) || "—",
    city: text(addresses[0]?.city, addresses[0]?.district) || "—",
    status: user?.isActive === false || apiCustomer.isActive === false || apiCustomer.status?.toLowerCase() === "inactive" ? "Inactive" : "Active",

    serviceLocations: addresses.map((address) => ({
      id: address.id ?? "",
      name: address.locationName ?? address.name ?? "Service Location",
      address: address.address ?? address.street ?? "",
      city: address.city ?? "",
      state: address.state ?? "",
      pincode: address.pincode ?? "",
      type: address.type ?? "Service",
    })),

    upcomingMaintenance: [],
    serviceHistory: [],
  };
}


// Supports either a direct array or a { data: [...] } response.

function extractCustomers(response: unknown): Customer[] {
  let value: unknown = response;
  for (let depth = 0; depth < 5 && value && typeof value === "object" && !Array.isArray(value); depth += 1) {
    const envelope = value as { data?: unknown; customers?: unknown; items?: unknown };
    if (Array.isArray(envelope.data)) { value = envelope.data; break; }
    if (Array.isArray(envelope.customers)) { value = envelope.customers; break; }
    if (Array.isArray(envelope.items)) { value = envelope.items; break; }
    value = envelope.data;
  }
  const rows = Array.isArray(value) ? value : undefined;

  if (!Array.isArray(rows)) {
    throw new Error(
      "Invalid customers API response: expected data array."
    );
  }

  return (rows as ApiCustomer[]).map(mapApiCustomer);
}



function extractCustomer(response: unknown): Customer {
  const body = response as {
    data?: unknown;
    customer?: unknown;
  };

  const raw =
    body?.data && !Array.isArray(body.data)
      ? body.data
      : body?.customer ?? response;

  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid customer API response.");
  }

  return mapApiCustomer(raw as ApiCustomer);
}


export const fetchCustomers = createAsyncThunk<
  Customer[],
  void,
  { rejectValue: string }
>("customers/fetchCustomers", async (_, { rejectWithValue }) => {
  try {
    const response = await api.get("/customers", { params: { page: 1, limit: 100 } });
    return extractCustomers(response.data);
  } catch (error: unknown) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const createCustomerAddress = createAsyncThunk<
  import("../models/admin/Customer").ServiceLocation,
  CreateCustomerAddressPayload,
  { rejectValue: string }
>("customers/createAddress", async (payload, { rejectWithValue }) => {
  try {
    const response = await api.post("/service-locations", payload);

    const envelope = response.data as { success?: unknown; data?: unknown } | null;
    const result = envelope?.data;
    const location = result && typeof result === "object" && !Array.isArray(result)
      ? result as Record<string, unknown>
      : null;
    const id = location?.id;
    if (envelope?.success !== true || !location || typeof id !== "string" || !id.trim()) {
      throw new Error(
        `The service location API response did not include data.id. Received response shape: ${JSON.stringify(describeResponseShape(response.data))}`,
      );
    }

    return {
      id,
      name: typeof location.locationName === "string" ? location.locationName : payload.locationName,
      address: typeof location.address === "string" ? location.address : payload.address,
      city: typeof location.city === "string" ? location.city : payload.city,
      state: typeof location.state === "string" ? location.state : payload.state,
      pincode: typeof location.pincode === "string" ? location.pincode : payload.pincode,
      type: typeof location.type === "string" ? location.type : "Service",
    };
  } catch (error: unknown) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const createCustomer = createAsyncThunk<
  Customer,
  CreateCustomerDto,
  { rejectValue: string }
>("customers/createCustomer", async (payload, { rejectWithValue }) => {
  try {
    const response = await api.post("/customers", {
      firstName: payload.firstName.trim(),
      lastName: payload.lastName.trim(),
      email: payload.email.trim().toLowerCase(),
      phone: payload.phone.trim(),
      password: payload.password,
    });
    return extractCustomer(response.data);
  } catch (error: unknown) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const updateCustomer = createAsyncThunk<
  Customer,
  UpdateCustomerPayload,
  { rejectValue: string }
>(
  "customers/updateCustomer",
  async ({ id, changes }, { rejectWithValue }) => {
    try {
      const response = await api.patch(
        `/customers/${encodeURIComponent(id)}`,
        changes
      );

      return extractCustomer(response.data);
    } catch (error: unknown) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

export const updateCustomerStatus = createAsyncThunk<
  { customerId: string; isActive: boolean },
  { customerId: string; userId: string; isActive: boolean },
  { rejectValue: string }
>("customers/updateStatus", async ({ customerId, userId, isActive }, { rejectWithValue }) => {
  try {
    await api.patch(`/users/${encodeURIComponent(userId)}/status`, { isActive });
    return { customerId, isActive };
  } catch (error: unknown) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const setCustomerPassword = createAsyncThunk<
  string,
  { id: string; newPassword: string },
  { rejectValue: string }
>("customers/setPassword", async ({ id, newPassword }, { rejectWithValue }) => {
  try {
    await api.patch(`/customers/${encodeURIComponent(id)}/password`, { newPassword });
    return id;
  } catch (error: unknown) {
    return rejectWithValue(getErrorMessage(error));
  }
});

export const deleteCustomer = createAsyncThunk<
  DeleteCustomerResult,
  Customer["id"],
  { rejectValue: string }
>(
  "customers/deleteCustomer",
  async (id, { rejectWithValue }) => {
    try {
      const response = await api.delete(
        `/customers/${encodeURIComponent(String(id))}`
      );
      const payload = response.data?.data ?? response.data;
      if (!payload || typeof payload.id !== "string") {
        throw new Error("Invalid customer deletion response.");
      }
      return {
        id: payload.id,
        deleted: Boolean(payload.deleted),
        deactivated: Boolean(payload.deactivated),
      };
    } catch (error: unknown) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

const customerSlice = createSlice({
  name: "customers",
  initialState,
  reducers: {
    clearCustomerError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCustomers.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCustomers.fulfilled, (state, action) => {
        state.loading = false;
        state.customers = action.payload;
      })
      .addCase(fetchCustomers.rejected, (state, action) => {
        state.loading = false;
        state.error =
          action.payload ?? "Failed to load customers.";
      })

      .addCase(createCustomer.pending, (state) => {
        state.creating = true;
        state.error = null;
      })
      .addCase(createCustomer.fulfilled, (state, action) => {
        state.creating = false;
        state.customers.unshift(action.payload);
      })
      .addCase(createCustomer.rejected, (state, action) => {
        state.creating = false;
        state.error = action.payload ?? "Failed to create customer.";
      })

      .addCase(updateCustomer.pending, (state) => {
        state.updating = true;
        state.error = null;
      })
      .addCase(updateCustomer.fulfilled, (state, action) => {
        state.updating = false;

        const index = state.customers.findIndex(
          (customer) => customer.id === action.payload.id
        );

        if (index !== -1) {
          state.customers[index] = action.payload;
        }
      })
      .addCase(updateCustomer.rejected, (state, action) => {
        state.updating = false;
        state.error =
          action.payload ?? "Failed to update customer.";
      })
      .addCase(updateCustomerStatus.fulfilled, (state, action) => {
        state.customers = state.customers.map((customer) =>
          customer.id === action.payload.customerId
            ? { ...customer, status: action.payload.isActive ? "Active" : "Inactive" }
            : customer
        );
      })

      .addCase(deleteCustomer.pending, (state) => {
        state.deleting = true;
        state.error = null;
      })
      .addCase(deleteCustomer.fulfilled, (state, action) => {
        state.deleting = false;
        if (action.payload.deactivated) {
          state.customers = state.customers.map((customer) =>
            String(customer.id) === String(action.payload.id)
              ? { ...customer, status: "Inactive" }
              : customer
          );
        } else {
          state.customers = state.customers.filter(
            (customer) => String(customer.id) !== String(action.payload.id)
          );
        }
      })
      .addCase(deleteCustomer.rejected, (state, action) => {
        state.deleting = false;
        state.error =
          action.payload ?? "Failed to delete customer.";
      });
  },
});

export const { clearCustomerError } = customerSlice.actions;
export default customerSlice.reducer;
