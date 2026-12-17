import type {
  HouseholdOut,
  MemberOut,
  InvitationOut,
} from "../types";
import type { ApiCore } from "./core";
import { rateLimitErrorFromResponse } from "./errors";

export const createHouseholdsApi = (
  { apiFetch, throwOnError }: ApiCore,
) => {
  const createHousehold = async (
    name: string,
    color?: string,
  ): Promise<HouseholdOut> => {
    const res = await apiFetch("/api/households", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, color: color ?? "#6366f1" }),
    });
    await throwOnError(res, "Failed to create household");
    return res.json() as Promise<HouseholdOut>;
  };

  const listHouseholds = async (): Promise<HouseholdOut[]> => {
    const res = await apiFetch("/api/households");
    if (!res.ok) throw new Error("Failed to load households");
    return res.json() as Promise<HouseholdOut[]>;
  };

  const updateHousehold = async (
    id: string,
    data: { name?: string; color?: string },
  ): Promise<HouseholdOut> => {
    const res = await apiFetch(`/api/households/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    await throwOnError(res, "Failed to update household");
    return res.json() as Promise<HouseholdOut>;
  };

  const leaveHousehold = async (id: string): Promise<void> => {
    const res = await apiFetch(`/api/households/${id}/leave`, {
      method: "POST",
    });
    await throwOnError(res, "Failed to leave household");
  };

  const joinHouseholdByCode = async (
    code: string,
  ): Promise<{ active_household_id: string }> => {
    const res = await apiFetch("/api/households/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    await throwOnError(res, "Failed to join household");
    return res.json() as Promise<{ active_household_id: string }>;
  };

  const rotateInviteCode = async (
    householdId: string,
  ): Promise<HouseholdOut> => {
    const res = await apiFetch(`/api/households/${householdId}/rotate-code`, {
      method: "POST",
    });
    await throwOnError(res, "Failed to rotate invite code");
    return res.json() as Promise<HouseholdOut>;
  };

  const listMembers = async (householdId: string): Promise<MemberOut[]> => {
    const res = await apiFetch(`/api/households/${householdId}/members`);
    if (!res.ok) throw new Error("Failed to load members");
    return res.json() as Promise<MemberOut[]>;
  };

  const removeMember = async (
    householdId: string,
    userId: string,
  ): Promise<void> => {
    const res = await apiFetch(
      `/api/households/${householdId}/members/${userId}`,
      { method: "DELETE" },
    );
    await throwOnError(res, "Failed to remove member");
  };

  const promoteMember = async (
    householdId: string,
    userId: string,
  ): Promise<MemberOut> => {
    const res = await apiFetch(
      `/api/households/${householdId}/members/${userId}/promote`,
      { method: "POST" },
    );
    await throwOnError(res, "Failed to promote member");
    return res.json() as Promise<MemberOut>;
  };

  const demoteMember = async (
    householdId: string,
    userId: string,
  ): Promise<MemberOut> => {
    const res = await apiFetch(
      `/api/households/${householdId}/members/${userId}/demote`,
      { method: "POST" },
    );
    await throwOnError(res, "Failed to step down as admin");
    return res.json() as Promise<MemberOut>;
  };

  const switchHousehold = async (householdId: string | null): Promise<void> => {
    const res = await apiFetch("/api/me/active-household", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ household_id: householdId }),
    });
    await throwOnError(res, "Failed to switch context");
  };

  const inviteUser = async (
    householdId: string,
    email: string,
  ): Promise<void> => {
    const res = await apiFetch(`/api/households/${householdId}/invitations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (res.status === 429) throw rateLimitErrorFromResponse(res);
    await throwOnError(res, "Failed to send invitation");
  };

  const listInvitations = async (): Promise<InvitationOut[]> => {
    const res = await apiFetch("/api/invitations");
    if (!res.ok) throw new Error("Failed to load invitations");
    return res.json() as Promise<InvitationOut[]>;
  };

  const listSignupInvitations = async (token: string): Promise<InvitationOut[]> => {
    const res = await apiFetch("/api/auth/signup-invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) throw new Error("Failed to load invitations");
    return res.json() as Promise<InvitationOut[]>;
  };

  const acceptInvitation = async (id: string): Promise<void> => {
    const res = await apiFetch(`/api/invitations/${id}/accept`, {
      method: "POST",
    });
    if (!res.ok) throw new Error("Failed to accept invitation");
  };

  const declineInvitation = async (id: string): Promise<void> => {
    const res = await apiFetch(`/api/invitations/${id}/decline`, {
      method: "POST",
    });
    if (!res.ok) throw new Error("Failed to decline invitation");
  };

  return {
    createHousehold,
    listHouseholds,
    updateHousehold,
    leaveHousehold,
    joinHouseholdByCode,
    rotateInviteCode,
    listMembers,
    removeMember,
    promoteMember,
    demoteMember,
    switchHousehold,
    inviteUser,
    listInvitations,
    listSignupInvitations,
    acceptInvitation,
    declineInvitation,
  };
};
