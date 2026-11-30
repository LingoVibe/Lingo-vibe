
import { randomUUID, timingSafeEqual } from "node:crypto";

const PAYPAL_API = "https://api-m.sandbox.paypal.com";

async function getAccessToken() {
  const clientId = process.env.ID_CLIENT_PAYPAL;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("Identifiants PayPal manquants.");
  }

  const credentials = Buffer.from(
    `${clientId}:${clientSecret}`
  ).toString("base64");

  const response = await fetch(
    `${PAYPAL_API}/v1/oauth2/token`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: "grant_type=client_credentials"
    }
  );

  const data = await response.json();

  if (!response.ok || !data.access_token) {
    throw new Error("Impossible de connecter PayPal.");
  }

  return data.access_token;
}

function isAuthorized(req) {
  const expected = process.env.PAYPAL_SETUP_TOKEN;
  const received = req.headers.authorization || "";

  if (!expected || !received.startsWith("Bearer ")) {
    return false;
  }

  const a = Buffer.from(received.slice(7));
  const b = Buffer.from(expected);

  return a.length === b.length &&
    timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Méthode non autorisée."
    });
  }

  if (!isAuthorized(req)) {
    return res.status(401).json({
      error: "Accès non autorisé."
    });
  }

  try {
    const accessToken = await getAccessToken();

    // 1. Kreye pwodwi DannyVibe-Net Premium
    const productResponse = await fetch(
      `${PAYPAL_API}/v1/catalogs/products`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "PayPal-Request-Id": randomUUID()
        },
        body: JSON.stringify({
          name: "DannyVibe-Net Premium",
          description: "Abonnement Premium mensuel",
          type: "SERVICE",
          category: "SOFTWARE"
        })
      }
    );

    const product = await productResponse.json();

    if (!productResponse.ok || !product.id) {
      throw new Error(
        product.message || "Erreur création produit PayPal."
      );
    }

    // 2. Kreye plan $5 USD chak mwa
    const planResponse = await fetch(
      `${PAYPAL_API}/v1/billing/plans`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "PayPal-Request-Id": randomUUID()
        },
        body: JSON.stringify({
          product_id: product.id,
          name: "DannyVibe-Net Premium Monthly",
          description: "5 USD par mois",
          billing_cycles: [
            {
              frequency: {
                interval_unit: "MONTH",
                interval_count: 1
              },
              tenure_type: "REGULAR",
              sequence: 1,
              total_cycles: 0,
              pricing_scheme: {
                fixed_price: {
                  value: "5.00",
                  currency_code: "USD"
                }
              }
            }
          ],
          payment_preferences: {
            auto_bill_outstanding: true,
            payment_failure_threshold: 3
          }
        })
      }
    );

    const plan = await planResponse.json();

    if (!planResponse.ok || !plan.id) {
      throw new Error(
        plan.message || "Erreur création plan PayPal."
      );
    }

    return res.status(200).json({
      success: true,
      message: "Plan Premium créé avec succès.",
      productId: product.id,
      planId: plan.id,
      price: "5.00 USD",
      interval: "MONTH"
    });

  } catch (error) {
    console.error("PayPal setup error:", error);

    return res.status(502).json({
      error: error.message || "Erreur PayPal."
    });
  }
}
