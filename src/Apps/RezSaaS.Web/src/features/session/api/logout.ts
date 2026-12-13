import { apiClient } from "@/shared/api/client";

// POST /api/auth/logout (204). The typed client uses the same-origin relative "/api"
// rewrite (CSP connect-src 'self', same-origin cookie). /api/auth/* is exempt from the
// global 401 redirect, so an already-expired session does not bounce to /giris here.
// Errors are swallowed: logout always ends on the login screen.
export async function logout(): Promise<void> {
  try {
    await apiClient.POST("/api/auth/logout");
  } catch {
    // Network failure: the caller still redirects.
  }
}
