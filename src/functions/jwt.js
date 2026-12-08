const crypto = require("crypto");

function sign(payload, secret, { expiresInSeconds } = {}) {
  if (!secret) {
    throw new Error("secretOrPrivateKey must have a value");
  }
  const iat = Math.floor(Date.now() / 1000);
  const claims = { ...payload, iat };
  if (typeof expiresInSeconds === "number") {
    claims.exp = iat + expiresInSeconds;
  }

  const headerB64 = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" })
  ).toString("base64url");
  const payloadB64 = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signingInput = `${headerB64}.${payloadB64}`;
  const sigB64 = crypto
    .createHmac("sha256", secret)
    .update(signingInput)
    .digest("base64url");

  return `${signingInput}.${sigB64}`;
}

function verify(token, secret) {
  if (!token || typeof token !== "string") {
    throw new Error("jwt must be provided");
  }
  if (!secret) {
    throw new Error("secretOrPublicKey must have a value");
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("jwt malformed");
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8"));
  if (header.alg !== "HS256") {
    throw new Error("invalid algorithm");
  }

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest();
  const actualSig = Buffer.from(sigB64, "base64url");

  if (
    expectedSig.length !== actualSig.length ||
    !crypto.timingSafeEqual(expectedSig, actualSig)
  ) {
    throw new Error("invalid signature");
  }

  const claims = JSON.parse(
    Buffer.from(payloadB64, "base64url").toString("utf8")
  );
  if (
    typeof claims.exp === "number" &&
    Math.floor(Date.now() / 1000) >= claims.exp
  ) {
    throw new Error("jwt expired");
  }

  return claims;
}

module.exports = { sign, verify };
