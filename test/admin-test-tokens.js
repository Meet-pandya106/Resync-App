/**
 * Standard Test JWT Tokens for Admin Test Suites
 * Encodes genuine 3-part JWTs with standard Supabase claims (sub, aal, amr).
 */

function makeMockJwt(payload) {
  const h = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const p = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${h}.${p}.mock_signature`;
}

const adminTokenAal2 = makeMockJwt({
  sub: "admin-user-456",
  aal: "aal2",
  amr: [{ method: "totp", timestamp: Math.floor(Date.now() / 1000) }],
});

const adminTokenAal1 = makeMockJwt({
  sub: "admin-user-456",
  aal: "aal1",
});

const moderatorTokenAal2 = makeMockJwt({
  sub: "moderator-user-999",
  aal: "aal2",
  amr: [{ method: "totp", timestamp: Math.floor(Date.now() / 1000) }],
});

const regularUserToken = makeMockJwt({
  sub: "regular-user-123",
  aal: "aal1",
});

module.exports = {
  makeMockJwt,
  adminTokenAal2,
  adminTokenAal1,
  moderatorTokenAal2,
  regularUserToken,
};
