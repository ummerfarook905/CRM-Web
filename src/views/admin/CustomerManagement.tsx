
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { ElementType, FormEvent, ReactNode } from "react";

import {
  Calendar,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  MapPin,
  Plus,
  Search,
  User,
  Users,
  Trash2,
  X,
} from "lucide-react";

import type { Customer } from "../../models/admin/Customer";
import { useCustomerViewModel } from "../../viewmodels/admin/UseCustomerViewModel";
import { useAppDispatch, useAppSelector } from "../../app/Hooks";
import { createCustomer, setCustomerPassword, updateCustomerStatus, type CreateCustomerDto } from "../../services/CustomerSlice";

export default function CustomerManagement() {
  const dispatch = useAppDispatch();
  const role = useAppSelector((state) => state.auth.user?.role);
  const canDelete = role === "admin" || role === "super_admin";
  const [showCreate, setShowCreate] = useState(false);
  const [passwordTarget, setPasswordTarget] = useState<Customer | null>(null);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState("");
  const {
    customers,
    filteredCustomers,
    search,
    setSearch,
    loading,
    updating,
    deleting,
    error,
    deleteMessage,
    activeCustomers,
    totalServiceLocations,
    totalUpcomingMaintenance,
    selectedCustomer,
    editingCustomer,
    showDetails,
    showForm,
    openDetails,
    closeDetails,
    openEditCustomer,
    closeForm,
    handleUpdateCustomer,
    handleDeleteCustomer,
  } = useCustomerViewModel();

  const openSetPassword = (customer: Customer) => {
    if (!customer.hasLoginAccount) return;
    setPasswordMessage("");
    setPasswordError("");
    setPasswordTarget(customer);
  };

  const toggleCustomerStatus = async (customer: Customer) => {
    if (!customer.userId || !customer.hasLoginAccount) return;
    setStatusUpdatingId(customer.id);
    setStatusError("");
    try {
      await dispatch(updateCustomerStatus({
        customerId: customer.id,
        userId: customer.userId,
        isActive: customer.status !== "Active",
      })).unwrap();
    } catch (cause: unknown) {
      setStatusError(
        cause instanceof Error ? cause.message : "Unable to update account status.",
      );
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const savePassword = async (newPassword: string) => {
    if (!passwordTarget?.hasLoginAccount) return;
    setPasswordSaving(true);
    try {
      await dispatch(setCustomerPassword({ id: passwordTarget.id, newPassword })).unwrap();
      setPasswordMessage(`Password updated for ${passwordTarget.name}.`);
      setPasswordError("");
      setPasswordTarget(null);
    } catch (cause: unknown) {
      const message =
        cause instanceof Error ? cause.message : "Unable to set the customer password.";
      const isNoLoginAccount =
        /no login account|has no login account|directory.?only/i.test(message);
      if (isNoLoginAccount) {
        setPasswordMessage(
          "This customer is directory-only and has no login account. Password changes are not available.",
        );
      } else {
        setPasswordError(message);
      }
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Customer Management
          </p>

          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Client Directory
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Manage customers, service locations and service history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-900"
        >
          <Plus size={17} />
          Add Customer
        </button>
      </div>

      {loading && (
        <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-700">
          Loading customers...
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {deleteMessage && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {deleteMessage}
        </div>
      )}

      {passwordMessage && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{passwordMessage}</div>}

      {passwordError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {passwordError}
        </div>
      )}
      {statusError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {statusError}
        </div>
      )}

      {deleting && (
        <p role="status" className="text-xs font-medium text-slate-500">
          Processing customer deletion…
        </p>
      )}

      {/* SUMMARY CARDS */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Total Customers"
          value={customers.length.toString()}
          icon={Users}
          iconClass="bg-indigo-50 text-indigo-700"
        />

        <SummaryCard
          title="Active Customers"
          value={activeCustomers.toString()}
          icon={User}
          iconClass="bg-emerald-50 text-emerald-700"
        />

        <SummaryCard
          title="Service Locations"
          value={totalServiceLocations.toString()}
          icon={MapPin}
          iconClass="bg-blue-50 text-blue-700"
        />

        <SummaryCard
          title="Upcoming Maintenance"
          value={totalUpcomingMaintenance.toString()}
          icon={Calendar}
          iconClass="bg-orange-50 text-orange-700"
        />
      </div>

      {/* CUSTOMER DIRECTORY */}
      <div className="w-full min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {/* TABLE HEADER AND SEARCH */}
        <div className="border-b border-slate-200 p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Customer Directory
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                View and manage all customer accounts.
              </p>
            </div>

            <div className="relative w-full lg:w-80">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search customers..."
                aria-label="Search customers"
                className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-100"
              />
            </div>
          </div>
        </div>

        {/* MOBILE CUSTOMER CARDS */}
        <div className="space-y-3 p-3 sm:p-4 md:hidden">
          {filteredCustomers.length === 0 ? (
            <EmptyCustomers />
          ) : (
            filteredCustomers.map((customer) => (
              <div
                key={customer.id}
                className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-emerald-200"
              >
                {/* CUSTOMER INFORMATION */}
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-sm font-bold text-emerald-800">
                    {(customer.name?.trim()?.charAt(0) || "?").toUpperCase()}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold text-slate-900">
                      {customer.name || customer.company || "—"}
                    </p>

                    <p className="mt-1 break-words text-xs text-slate-500">
                      {customer.customerCode}{customer.company && customer.company !== customer.name ? ` · ${customer.company}` : ""}
                    </p>

                    <div className="mt-2">
                      <CustomerStatus status={customer.status} />
                    </div>
                    <span className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${customer.hasLoginAccount ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{customer.hasLoginAccount ? "Login account" : "Directory only"}</span>
                  </div>
                </div>

                {/* CONTACT AND LOCATION */}
                <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 min-[375px]:grid-cols-2">
                  <div className="min-w-0">
                    <FieldLabel>Phone</FieldLabel>
                    <p className="mt-1 break-words text-xs text-slate-700">
                      {customer.phone}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <FieldLabel>Email</FieldLabel>
                    <p className="mt-1 break-all text-xs text-slate-500">
                      {customer.email}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <FieldLabel>Location</FieldLabel>
                    <div className="mt-1 flex min-w-0 items-start gap-1.5 text-xs text-slate-600">
                      <MapPin
                        size={13}
                        className="mt-0.5 shrink-0 text-slate-400"
                      />
                      <span className="break-words">{customer.city}</span>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <FieldLabel>Service Locations</FieldLabel>
                    <div className="mt-1">
                      <span className="inline-flex max-w-full rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                        {customer.serviceLocations.length} Locations
                      </span>
                    </div>
                  </div>
                </div>

                {/* MOBILE ACTIONS */}
                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => openDetails(customer)}
                    aria-label={`View ${customer.name}`}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                  >
                    <Eye size={16} />
                    View
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditCustomer(customer)}
                    aria-label={`Edit ${customer.name}`}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                  >
                    <Edit3 size={16} />
                    Edit
                  </button>

                  {customer.hasLoginAccount && <button
                    type="button"
                    onClick={() => openSetPassword(customer)}
                    aria-label={`Set password for ${customer.name}`}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                  ><KeyRound size={16} />Set password</button>}

                  {canDelete && customer.hasLoginAccount && <button
                    type="button"
                    disabled={statusUpdatingId === customer.id}
                    onClick={() => void toggleCustomerStatus(customer)}
                    aria-label={`${customer.status === "Active" ? "Deactivate" : "Activate"} ${customer.name}`}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-50"
                  >
                    {customer.status === "Active" ? "Deactivate account" : "Activate account"}
                  </button>}

                  {canDelete && <button
                    type="button"
                    onClick={() => handleDeleteCustomer(customer)}
                    aria-label={`Delete ${customer.name}`}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-100"
                  >
                    <Trash2 size={16} />
                    Delete
                  </button>}
                </div>
              </div>
            ))
          )}
        </div>

        {/* DESKTOP AND TABLET TABLE */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[900px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left">
                <TableHeader>Customer</TableHeader>
                <TableHeader>Contact</TableHeader>
                <TableHeader>Location</TableHeader>
                <TableHeader>Service Locations</TableHeader>
                <TableHeader>Status</TableHeader>

                <th className="whitespace-nowrap px-5 py-3 text-right text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody>
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center">
                    <EmptyCustomers />
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((customer) => (
                  <tr
                    key={customer.id}
                    className="border-b border-slate-100 transition hover:bg-slate-50"
                  >
                    {/* CUSTOMER */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-sm font-bold text-emerald-800">
                          {(customer.name?.trim()?.charAt(0) || "?").toUpperCase()}
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {customer.name || customer.company || "—"}
                          </p>

                          <p className="mt-0.5 whitespace-nowrap text-[11px] text-slate-500">
                            {customer.customerCode}{customer.company && customer.company !== customer.name ? ` · ${customer.company}` : ""}
                          </p>
                          <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${customer.hasLoginAccount ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{customer.hasLoginAccount ? "Login account" : "Directory only"}</span>
                        </div>
                      </div>
                    </td>

                    {/* CONTACT */}
                    <td className="px-5 py-4">
                      <p className="text-xs text-slate-700">
                        {customer.phone}
                      </p>

                      <p className="mt-1 text-[11px] text-slate-400">
                        {customer.email}
                      </p>
                    </td>

                    {/* LOCATION */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-1.5 text-xs text-slate-600">
                        <MapPin
                          size={13}
                          className="shrink-0 text-slate-400"
                        />
                        {customer.city}
                      </div>
                    </td>

                    {/* SERVICE LOCATIONS */}
                    <td className="px-5 py-4">
                      <span className="whitespace-nowrap rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                        {customer.serviceLocations.length} Locations
                      </span>
                    </td>

                    {/* STATUS */}
                    <td className="px-5 py-4">
                      <CustomerStatus status={customer.status} />
                    </td>

                    {/* ACTIONS */}
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openDetails(customer)}
                          title="View customer"
                          aria-label={`View ${customer.name}`}
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-blue-50 hover:text-blue-700"
                        >
                          <Eye size={16} />
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditCustomer(customer)}
                          title="Edit customer"
                          aria-label={`Edit ${customer.name}`}
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-emerald-50 hover:text-emerald-700"
                        >
                          <Edit3 size={16} />
                        </button>

                        {customer.hasLoginAccount && <button
                          type="button"
                          onClick={() => openSetPassword(customer)}
                          title="Set customer password"
                          aria-label={`Set password for ${customer.name}`}
                          className="rounded-lg p-2 text-amber-700 transition hover:bg-amber-50"
                        >
                          <KeyRound size={16} />
                        </button>}

                        {canDelete && customer.hasLoginAccount && <button
                          type="button"
                          disabled={statusUpdatingId === customer.id}
                          onClick={() => void toggleCustomerStatus(customer)}
                          title={customer.status === "Active" ? "Deactivate account" : "Activate account"}
                          aria-label={`${customer.status === "Active" ? "Deactivate" : "Activate"} ${customer.name}`}
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 disabled:opacity-50"
                        >
                          {customer.status === "Active" ? "Deactivate" : "Activate"}
                        </button>}

                        {canDelete && <button
                          type="button"
                          onClick={() => handleDeleteCustomer(customer)}
                          title="Delete customer"
                          aria-label={`Delete ${customer.name}`}
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 size={16} />
                        </button>}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* FOOTER */}
        <div className="border-t border-slate-200 px-4 py-3 sm:px-5">
          <p className="text-xs text-slate-500">
            Showing{" "}
            <span className="font-semibold text-slate-700">
              {filteredCustomers.length}
            </span>{" "}
            of{" "}
            <span className="font-semibold text-slate-700">
              {customers.length}
            </span>{" "}
            customers
          </p>
        </div>
      </div>

      {/* CUSTOMER DETAILS MODAL */}
      {showDetails && selectedCustomer && (
        <CustomerDetailsModal
          customer={selectedCustomer}
          onClose={closeDetails}
        />
      )}

      {/* EDIT CUSTOMER MODAL */}
      {showForm && editingCustomer && (
        <CustomerFormModal
          key={editingCustomer.id}
          customer={editingCustomer}
          onClose={closeForm}
          onSave={handleUpdateCustomer}
          isSaving={updating}
        />
      )}
      {showCreate && (
        <CustomerCreateModal
          onClose={() => setShowCreate(false)}
          onCreate={async (payload) => {
            await dispatch(createCustomer(payload)).unwrap();
            setShowCreate(false);
          }}
        />
      )}
      {passwordTarget && <CustomerPasswordModal
        key={passwordTarget.id}
        customer={passwordTarget}
        isSaving={passwordSaving}
        onClose={() => { if (!passwordSaving) setPasswordTarget(null); }}
        onSave={savePassword}
      />}
    </div>
  );
}

function CustomerPasswordModal({ customer, isSaving, onClose, onSave }: {
  customer: Customer;
  isSaving: boolean;
  onClose: () => void;
  onSave: (password: string) => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    if (password.length < 8) { setError("Password must be at least 8 characters."); return; }
    if (password !== confirmation) { setError("Passwords do not match."); return; }
    try { await onSave(password); setPassword(""); setConfirmation(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to set the customer password."); }
  };
  return <Modal onClose={onClose}>
    <div className="flex items-center justify-between border-b border-slate-200 p-5"><div><p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Customer account</p><h2 className="mt-1 text-lg font-bold text-slate-900">Set password</h2><p className="mt-1 text-sm text-slate-500">{customer.name} · {customer.email}</p></div><button type="button" onClick={onClose} disabled={isSaving} aria-label="Close set password" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 disabled:opacity-50"><X size={18}/></button></div>
    <form onSubmit={(event) => void submit(event)} className="space-y-4 p-5"><InputField label="New password" type="password" required value={password} onChange={setPassword} placeholder="At least 8 characters"/><InputField label="Confirm new password" type="password" required value={confirmation} onChange={setConfirmation} placeholder="Enter the password again"/>{error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}<div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={onClose} disabled={isSaving} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">Cancel</button><button type="submit" disabled={isSaving} className="rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{isSaving ? "Saving…" : "Set password"}</button></div></form>
  </Modal>;
}

function CustomerCreateModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (payload: CreateCustomerDto) => Promise<void>;
}) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setSaving(true);
    try {
      await onCreate({ firstName, lastName, email, phone, password });
    } catch (reason) {
      setError(typeof reason === "string" ? reason : reason instanceof Error ? reason.message : "Unable to create customer.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal onClose={onClose}>
      <div className="flex items-center justify-between border-b border-slate-200 p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Customer Management</p>
          <h2 className="mt-1 text-lg font-bold text-slate-900">Add Customer</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={18}/></button>
      </div>
      <form onSubmit={(event) => void submit(event)} className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField label="First name" value={firstName} onChange={setFirstName} required />
          <InputField label="Last name" value={lastName} onChange={setLastName} required />
          <InputField label="Email" value={email} onChange={setEmail} type="email" required />
          <InputField label="Phone" value={phone} onChange={setPhone} required />
          <InputField label="Temporary password" value={password} onChange={setPassword} type="password" required />
        </div>
        {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
          <button type="submit" disabled={saving} className="rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50">{saving ? "Creating…" : "Create Customer"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* =====================================================
   SUMMARY CARD
===================================================== */

interface SummaryCardProps {
  title: string;
  value: string;
  icon: ElementType;
  iconClass: string;
}

function SummaryCard({
  title,
  value,
  icon: Icon,
  iconClass,
}: SummaryCardProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
            {title}
          </p>

          <p className="mt-1 text-2xl font-bold text-slate-900">
            {value}
          </p>
        </div>

        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
        >
          <Icon size={19} />
        </div>
      </div>
    </div>
  );
}

/* =====================================================
   TABLE HEADER
===================================================== */

function TableHeader({ children }: { children: ReactNode }) {
  return (
    <th className="whitespace-nowrap px-5 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-500">
      {children}
    </th>
  );
}

/* =====================================================
   FIELD LABEL
===================================================== */

function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
      {children}
    </p>
  );
}

/* =====================================================
   CUSTOMER STATUS
===================================================== */

function CustomerStatus({
  status,
}: {
  status: Customer["status"];
}) {
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold ${
        status === "Active"
          ? "bg-emerald-50 text-emerald-700"
          : "bg-slate-100 text-slate-500"
      }`}
    >
      {status}
    </span>
  );
}

/* =====================================================
   EMPTY CUSTOMERS
===================================================== */

function EmptyCustomers() {
  return (
    <div className="px-4 py-8 text-center">
      <Users size={30} className="mx-auto text-slate-300" />

      <p className="mt-3 text-sm font-semibold text-slate-700">
        No customers found
      </p>

      <p className="mt-1 text-xs text-slate-400">
        Try a different search term.
      </p>
    </div>
  );
}

/* =====================================================
   CUSTOMER DETAILS MODAL
===================================================== */

interface CustomerDetailsModalProps {
  customer: Customer;
  onClose: () => void;
  // onSave: (customer: Customer) => void | Promise<void>;
  // isSaving: boolean;
}

function CustomerDetailsModal({
  customer,
  onClose,
}: CustomerDetailsModalProps) {
  return (
    <Modal onClose={onClose}>
      {/* HEADER */}
      <div className="border-b border-slate-200 p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-lg font-bold text-emerald-800">
              {customer.name.charAt(0).toUpperCase()}
            </div>

            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-700">
                {customer.customerCode}
              </p>

              <h2 className="break-words text-xl font-bold text-slate-900">
                {customer.name || customer.company || "—"}
              </h2>

              <p className="text-xs text-slate-500">
                {customer.customerCode}{customer.company && customer.company !== customer.name ? ` · ${customer.company}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close customer details"
            className="shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="max-h-[70vh] overflow-y-auto p-5">
        {/* CUSTOMER INFORMATION */}
        <section>
          <h3 className="text-sm font-bold text-slate-900">
            Customer Details
          </h3>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <InfoItem
              label="Contact Person"
              value={customer.name}
              icon={User}
            />

            <InfoItem label="Organization" value={customer.organizationName || "—"} icon={FileText} />
            <InfoItem label="Customer account" value={customer.hasLoginAccount ? "Login enabled" : "Directory only"} icon={Users} />
            <InfoItem
              label="Phone"
              value={customer.phone}
              icon={User}
            />

            <InfoItem
              label="Email"
              value={customer.email}
              icon={FileText}
            />

            <InfoItem
              label="City"
              value={customer.city}
              icon={MapPin}
            />

            <InfoItem
              label="Status"
              value={customer.status}
              icon={Users}
            />
          </div>
        </section>

        {/* SERVICE LOCATIONS */}
        <section className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Service Locations
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Locations where services are provided.
              </p>
            </div>

            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-700">
              {customer.serviceLocations.length} Locations
            </span>
          </div>

          <div className="mt-3 space-y-2">
            {customer.serviceLocations.length === 0 ? (
              <p className="rounded-lg bg-slate-50 p-4 text-center text-xs text-slate-500">
                No service locations available.
              </p>
            ) : (
              customer.serviceLocations.map((location) => (
                <div
                  key={location.id}
                  className="rounded-lg border border-slate-200 p-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                      <MapPin size={15} />
                    </div>

                    <div className="min-w-0">
                      <p className="break-words text-xs font-semibold text-slate-800">
                        {location.name}
                      </p>

                      <p className="mt-1 text-[11px] text-slate-500">
                        {location.address}, {location.city}
                      </p>

                      <span className="mt-2 inline-block rounded-full bg-slate-100 px-2 py-1 text-[9px] font-semibold text-slate-600">
                        {location.type}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* UPCOMING MAINTENANCE */}
        <section className="mt-6">
          <h3 className="text-sm font-bold text-slate-900">
            Upcoming Maintenance
          </h3>

          <div className="mt-3 space-y-2">
            {customer.upcomingMaintenance.length === 0 ? (
              <div className="rounded-lg bg-slate-50 p-4 text-center text-xs text-slate-500">
                No upcoming maintenance scheduled.
              </div>
            ) : (
              customer.upcomingMaintenance.map((maintenance, index) => (
                <div
                  key={`${maintenance.service}-${maintenance.date}-${index}`}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 p-3 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
                      <Calendar size={15} />
                    </div>

                    <div className="min-w-0">
                      <p className="break-words text-xs font-semibold text-slate-800">
                        {maintenance.service}
                      </p>

                      <p className="mt-1 text-[10px] text-slate-500">
                        {maintenance.location}
                      </p>
                    </div>
                  </div>

                  <p className="pl-11 text-[10px] font-semibold text-slate-600 sm:pl-0">
                    {maintenance.date}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        {/* SERVICE HISTORY */}
        <section className="mt-6">
          <h3 className="text-sm font-bold text-slate-900">
            Previous Work / Service History
          </h3>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[600px]">
              <thead>
                <tr className="border-b border-slate-200 text-left">
                  <TableHeader>Service</TableHeader>
                  <TableHeader>Location</TableHeader>
                  <TableHeader>Technician</TableHeader>
                  <TableHeader>Date</TableHeader>
                  <TableHeader>Status</TableHeader>
                </tr>
              </thead>

              <tbody>
                {customer.serviceHistory.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-6 text-center text-xs text-slate-500"
                    >
                      No service history available.
                    </td>
                  </tr>
                ) : (
                  customer.serviceHistory.map((history) => (
                    <tr
                      key={history.id}
                      className="border-b border-slate-100"
                    >
                      <td className="px-5 py-3 text-xs font-medium text-slate-800">
                        {history.service}
                      </td>

                      <td className="px-5 py-3 text-xs text-slate-500">
                        {history.location}
                      </td>

                      <td className="px-5 py-3 text-xs text-slate-500">
                        {history.technician}
                      </td>

                      <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-500">
                        {history.date}
                      </td>

                      <td className="px-5 py-3">
                        <span
                          className={`whitespace-nowrap rounded-full px-2 py-1 text-[9px] font-bold ${
                            history.status === "Completed"
                              ? "bg-emerald-50 text-emerald-700"
                              : history.status === "Pending"
                                ? "bg-orange-50 text-orange-700"
                                : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {history.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </Modal>
  );
}

/* =====================================================
   EDIT CUSTOMER FORM MODAL
===================================================== */

interface CustomerFormModalProps {
  customer: Customer;
  onClose: () => void;
  onSave: (customer: Customer, newPassword?: string) => void | Promise<void>;
  isSaving: boolean;
}

function CustomerFormModal({
  customer,
  onClose,
  onSave,
  isSaving,
}: CustomerFormModalProps) {
  const nameParts = customer.name.trim().split(/\s+/);

  const [firstName, setFirstName] = useState(nameParts[0] ?? "");
  const [lastName, setLastName] = useState(nameParts.slice(1).join(" "));
  const [email, setEmail] = useState(customer.email ?? "");
  const [phone, setPhone] = useState(customer.phone ?? "");
  const [organizationName, setOrganizationName] = useState(customer.organizationName || (customer.company === "—" ? "" : customer.company));
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const isBusy = isSaving || saving;

  const closeWhenIdle = () => {
    if (!isBusy) onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusy) return;
    setError("");

    if (!firstName.trim()) {
      setError("First name is required.");
      return;
    }
    if ((newPassword || confirmPassword) && newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if ((newPassword || confirmPassword) && newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    const updatedCustomer: Customer = {
      ...customer,
      name: [firstName.trim(), lastName.trim()].filter(Boolean).join(" "),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      company: organizationName.trim() || "—",
      organizationName: organizationName.trim(),
    };

    try {
      setSaving(true);
      await onSave(updatedCustomer, newPassword || undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update customer. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal onClose={closeWhenIdle}>
      {/* HEADER */}
      <div className="flex items-center justify-between border-b border-slate-200 p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
            Customer Management
          </p>

          <h2 className="mt-1 text-lg font-bold text-slate-900">
            Edit Customer
          </h2>
        </div>

        <button
          type="button"
          onClick={closeWhenIdle}
          disabled={isBusy}
          aria-label="Close edit customer form"
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X size={18} />
        </button>
      </div>

      {/* FORM */}
      <form onSubmit={handleSubmit} className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            label="First Name"
            value={firstName}
            onChange={setFirstName}
            placeholder="Enter customer name"
            required
          />

          <InputField
            label="Last Name"
            value={lastName}
            onChange={setLastName}
            placeholder="Enter company name"
          />

          <InputField label="Email" type="email" value={email} onChange={setEmail} placeholder="customer@example.com" required />

          <InputField
            label="Phone"
            value={phone}
            onChange={setPhone}
            placeholder="+91 XXXXX XXXXX"
            required
          />

          <InputField label="Organization" value={organizationName} onChange={setOrganizationName} placeholder="Company name" />
          {customer.hasLoginAccount && (
            <>
              <InputField
                label="New password (optional)"
                type="password"
                value={newPassword}
                onChange={setNewPassword}
                placeholder="Leave blank to keep current password"
              />
              <InputField
                label="Confirm new password"
                type="password"
                value={confirmPassword}
                onChange={setConfirmPassword}
                placeholder="Re-enter new password"
              />
            </>
          )}
        </div>
        {customer.hasLoginAccount && (
          <p className="text-xs text-slate-500">
            Password must be at least 8 characters. Leave both password fields blank to keep the current password.
          </p>
        )}

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        {/* FORM ACTIONS */}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={closeWhenIdle}
            disabled={isBusy}
            className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={isBusy}
            className="rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isBusy ? "Updating..." : "Update Customer"}
          </button>

        </div>
      </form>
    </Modal>
  );
}

/* =====================================================
   INPUT FIELD
===================================================== */

interface InputFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
}

function InputField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  required = false,
}: InputFieldProps) {
  const [showPassword, setShowPassword] = useState(false);
  const inputId = `customer-${label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")}`;

  return (
    <div>
      <label
        htmlFor={inputId}
        className="mb-1.5 block text-xs font-semibold text-slate-700"
      >
        {label}
        {required && <span className="ml-1 text-red-500">*</span>}
      </label>

      <div className="relative">
        <input
          id={inputId}
          type={type === "password" && showPassword ? "text" : type}
          value={value}
          required={required}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 pr-10 text-sm outline-none placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
        />
        {type === "password" && (
          <button
            type="button"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((visible) => !visible)}
            className="absolute inset-y-0 right-0 inline-flex items-center px-3 text-slate-500"
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
    </div>
  );
}

/* =====================================================
   INFO ITEM
===================================================== */

interface InfoItemProps {
  label: string;
  value: string;
  icon: ElementType;
}

function InfoItem({ label, value, icon: Icon }: InfoItemProps) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <div className="flex items-center gap-2">
        <Icon size={14} className="text-slate-400" />

        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          {label}
        </p>
      </div>

      <p className="mt-1 break-words text-xs font-semibold text-slate-800">
        {value}
      </p>
    </div>
  );
}

/* =====================================================
   REUSABLE MODAL
===================================================== */

interface ModalProps {
  children: ReactNode;
  onClose: () => void;
}

function Modal({ children, onClose }: ModalProps) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);

  return createPortal((
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/30 p-4 backdrop-blur-md sm:p-6">
      <button
        type="button"
        aria-label="Close modal"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default"
      />

      <div
        role="dialog"
        aria-modal="true"
        className="relative z-10 max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        {children}
      </div>
    </div>
  ), document.body);
}
