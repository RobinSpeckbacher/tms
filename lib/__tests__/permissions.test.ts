import {
  ALL_DEPARTMENTS,
  canWriteIn,
  canWriteSomewhere,
  isForbiddenError,
  resolveScope,
  type Access,
} from "../permissions";

const member: Access = {
  userId: "user_1",
  tenant: { id: "t1", name: "Alpha" },
  isAdmin: false,
  departments: [
    { id: "nord", name: "Nord", permission: "READ" },
    { id: "sued", name: "Süd", permission: "WRITE" },
  ],
};
const admin: Access = {
  ...member,
  isAdmin: true,
  departments: member.departments.map((d) => ({ ...d, permission: "WRITE" })),
};

describe("resolveScope", () => {
  it("keeps a department the user is assigned to", () => {
    expect(resolveScope(member, "sued")).toBe("sued");
  });

  it("ignores a department the user cannot open", () => {
    expect(resolveScope(member, "fremd")).toBe("nord");
    expect(resolveScope(member, undefined)).toBe("nord");
  });

  it("offers all departments to admins only", () => {
    expect(resolveScope(admin, ALL_DEPARTMENTS)).toBe(ALL_DEPARTMENTS);
    expect(resolveScope(member, ALL_DEPARTMENTS)).toBe("nord");
  });

  it("works for an admin before the first department exists", () => {
    expect(resolveScope({ ...admin, departments: [] }, undefined)).toBe(
      ALL_DEPARTMENTS,
    );
  });
});

describe("write access", () => {
  it("depends on the permission in the selected department", () => {
    expect(canWriteIn(member, "nord")).toBe(false);
    expect(canWriteIn(member, "sued")).toBe(true);
    expect(canWriteIn(member, "fremd")).toBe(false);
  });

  it("covers all departments for admins only", () => {
    expect(canWriteIn(admin, ALL_DEPARTMENTS)).toBe(true);
    expect(canWriteIn(member, ALL_DEPARTMENTS)).toBe(false);
  });

  it("allows shared data with WRITE in any department", () => {
    expect(canWriteSomewhere(member)).toBe(true);
    expect(
      canWriteSomewhere({ ...member, departments: [member.departments[0]] }),
    ).toBe(false);
  });
});

describe("isForbiddenError", () => {
  it("recognises database and storage errors", () => {
    expect(isForbiddenError({ code: "42501" })).toBe(true);
    expect(isForbiddenError({ statusCode: "403" })).toBe(true);
  });

  it("ignores other errors", () => {
    expect(isForbiddenError({ code: "23505" })).toBe(false);
    expect(isForbiddenError(new Error("x"))).toBe(false);
    expect(isForbiddenError(null)).toBe(false);
  });
});
