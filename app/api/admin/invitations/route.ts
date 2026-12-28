import { clerkClient } from "@clerk/nextjs/server";
import { z } from "zod";
import { authorize } from "@/lib/access";
import { isForbiddenError } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  tenant_role: z.enum(["ADMIN", "MEMBER"]),
  departments: z
    .array(
      z.object({
        department_id: z.uuid(),
        permission: z.enum(["READ", "WRITE"]),
      }),
    )
    .max(200),
});

const fail = (error: string, status: number) =>
  Response.json({ error }, { status });

/** Stores an invitation and lets Clerk send the e-mail. */
export async function POST(req: Request) {
  const auth = await authorize((access) => access.isAdmin);
  if ("response" in auth) return auth.response;

  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail("Bitte eine gültige E-Mail-Adresse angeben.", 400);
  const invitation = body.data;

  // With the caller's rights, so that the database checks them again.
  const supabase = await createClient();
  const { data: members, error: membersError } = await supabase
    .from("users")
    .select("email")
    .eq("tenant_id", auth.access.tenant.id);
  if (membersError) {
    console.error("Invitation: reading users failed:", membersError);
    return fail("Die Einladung konnte nicht gespeichert werden.", 500);
  }
  if (members.some((m) => String(m.email).toLowerCase() === invitation.email))
    return fail("Diese Person gehört bereits zu eurer Firma.", 409);

  const { error } = await supabase.from("tenant_invitations").insert(invitation);
  if (error) {
    if (error.code === "23505")
      return fail("Diese Adresse ist bereits eingeladen.", 409);
    if (isForbiddenError(error))
      return fail("Dafür fehlt dir die Berechtigung.", 403);
    console.error("Invitation: insert failed:", error);
    return fail("Die Einladung konnte nicht gespeichert werden.", 500);
  }

  // Access depends on the stored invitation only. Without the e-mail the person
  // can still register or sign in with this address.
  let emailSent = true;
  try {
    const clerk = await clerkClient();
    await clerk.invitations.createInvitation({
      emailAddress: invitation.email,
      redirectUrl: new URL("/sign-up", req.url).toString(),
      ignoreExisting: true,
    });
  } catch (cause) {
    console.error("Invitation: Clerk did not send the e-mail:", cause);
    emailSent = false;
  }
  return Response.json({ emailSent }, { status: 201 });
}
