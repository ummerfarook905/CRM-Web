
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { api } from "../api/axios";

export interface Category {
  id: string;
  name: string;
  /** null for a main category; the main category's id for a subcategory. */
  parentId: string | null;
}

interface CategoriesState {
  items: Category[];
  loading: boolean;
  error: string | null;
}

const initialState: CategoriesState = {
  items: [],
  loading: false,
  error: null,
};

const normalizeCategory = (item: any): Category | null => {
  if (!item || typeof item === "string" || item.id == null || !item.name) {
    return null;
  }

  return {
    id: String(item.id),
    name: String(item.name),
    parentId: item.parentId ? String(item.parentId) : null,
  };
};

export const fetchCategories = createAsyncThunk<
  Category[],
  void,
  { rejectValue: string }
>("categories/fetchAll", async (_, { rejectWithValue }) => {
  try {
    const response = await api.get("/service-categories/tree");
    const result = response.data?.data ?? response.data;
    const items = Array.isArray(result) ? result : result?.categories;

    if (!Array.isArray(items)) {
      return rejectWithValue("The categories API did not return a list.");
    }

    // Main categories first, each followed by its subcategories.
    const categories = items
      .flatMap((item: any) => [item, ...(item?.subcategories ?? [])])
      .map(normalizeCategory);

    if (categories.some((category) => category === null)) {
      return rejectWithValue(
        "Each category response must contain an id and name."
      );
    }

    return categories as Category[];
  } catch (error: any) {
    return rejectWithValue(
      error.response?.data?.message ?? "Failed to fetch categories."
    );
  }
});

export const createCategory = createAsyncThunk<
  Category,
  { name: string; parentId?: string },
  { rejectValue: string }
>("categories/create", async ({ name, parentId }, { rejectWithValue }) => {
  try {
    const response = await api.post("/service-categories", {
      name: name.trim(),
      ...(parentId ? { parentId } : {}),
    });

    const result = response.data?.data ?? response.data;
    const category = normalizeCategory(result?.category ?? result);

    if (!category) {
      return rejectWithValue(
        "The category response must contain an id and name."
      );
    }

    return category;
  } catch (error: any) {
    const message = error.response?.data?.message;

    return rejectWithValue(
      Array.isArray(message)
        ? message.join(", ")
        : message ?? "Failed to create category."
    );
  }
});

export const updateCategory = createAsyncThunk<
  Category,
  { id: string; name: string; parentId?: string },
  { rejectValue: string }
>("categories/update", async ({ id, name, parentId }, { rejectWithValue }) => {
  try {
    const response = await api.patch(`/service-categories/${id}`, {
      name: name.trim(),
      ...(parentId ? { parentId } : {}),
    });

    const result = response.data?.data ?? response.data;
    const category = normalizeCategory(result?.category ?? result);

    if (!category) {
      return rejectWithValue(
        "The updated category response must contain an id and name."
      );
    }

    return category;
  } catch (error: any) {
    const message = error.response?.data?.message;

    return rejectWithValue(
      Array.isArray(message)
        ? message.join(", ")
        : message ?? "Failed to update category."
    );
  }
});


export const deleteCategory = createAsyncThunk<
  string,
  string,
  { rejectValue: string }
>("categories/delete", async (id, { rejectWithValue }) => {
  try {
    await api.delete(`/service-categories/${id}`);
    return id;
  } catch (error: any) {
    const message = error.response?.data?.message;

    return rejectWithValue(
      Array.isArray(message)
        ? message.join(", ")
        : message ?? "Failed to delete category."
    );
  }
});


const categoriesSlice = createSlice({
  name: "categories",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchCategories.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCategories.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchCategories.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload ?? "Failed to fetch categories.";
      })
      .addCase(createCategory.fulfilled, (state, action) => {
        const exists = state.items.some(
          (item) => item.id === action.payload.id
        );

        if (!exists) {
          state.items.push(action.payload);
        }
        state.error = null;
      })
      .addCase(createCategory.rejected, (state, action) => {
        state.error = action.payload ?? "Failed to create category.";
      })
      .addCase(updateCategory.fulfilled, (state, action) => {
        const index = state.items.findIndex(
          (category) => category.id === action.payload.id
        );

        if (index !== -1) {
          state.items[index] = action.payload;
        }

        state.error = null;
      })
      .addCase(updateCategory.rejected, (state, action) => {
        state.error = action.payload ?? "Failed to update category.";
      })
      .addCase(deleteCategory.pending, (state) => {
        state.error = null;
      })
      .addCase(deleteCategory.fulfilled, (state, action) => {
        state.items = state.items.filter(
          (category) => category.id !== action.payload
        );
        state.error = null;
      })
      .addCase(deleteCategory.rejected, (state, action) => {
        state.error = action.payload ?? "Failed to delete category.";
      });
  },
});

export default categoriesSlice.reducer;
