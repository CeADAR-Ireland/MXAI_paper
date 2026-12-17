import axios from "axios";

let cachedToken: string | null = null;
let expiresAt = 0;

export async function getCompanyToken(): Promise<string | null> {
  if (cachedToken && Date.now() < expiresAt) return cachedToken;

  try {
    const res = await axios.post(
      process.env.CEADAR_TOKEN_URL!,
      new URLSearchParams({
        grant_type: "client_credentials",
        client_id: process.env.CEADAR_CLIENT_ID!,
        client_secret: process.env.CEADAR_CLIENT_SECRET!,
      }),
    );

    console.log("isPremium", res);

    cachedToken = res.data.access_token;
    expiresAt = Date.now() + (res.data.expires_in - 30) * 1000;
    return cachedToken;
  } catch (err) {
    console.log("err while validating from ceadar keycloak", err);
    return null;
  }
}

export function invalidateCompanyToken(): void {
  cachedToken = null;
  expiresAt = 0;
}

export async function checkPremiumEnabled(): Promise<boolean> {
  if (!process.env.CEADAR_CLIENT_ID) return false;

  try {
    let isPremium = await getCompanyToken();
    if (isPremium) {
      return true;
    } else {
      return false;
    }
  } catch {
    return false;
  }
}
