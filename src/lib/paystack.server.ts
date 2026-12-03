type JsonRecord = Record<string, unknown>;

export type PaystackTransaction = {
  reference: string;
  amount: number;
  currency: string;
  status: string;
  id: number;
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null;
}

function getSecretKey() {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    throw new Error("Missing PAYSTACK_SECRET_KEY environment variable");
  }
  return secretKey;
}

async function paystackRequest(path: string, body?: JsonRecord) {
  const response = await fetch(`https://api.paystack.co${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${getSecretKey()}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const result: unknown = await response.json();
  if (!response.ok || !isRecord(result) || result.status !== true) {
    const message =
      isRecord(result) && typeof result.message === "string"
        ? result.message
        : "Paystack request failed";
    throw new Error(message);
  }

  return result;
}

export async function initializePaystackTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  metadata: JsonRecord;
}) {
  if (!Number.isSafeInteger(input.amountKobo) || input.amountKobo <= 0) {
    throw new Error("Paystack amount must be a positive whole number of kobo");
  }

  const result = await paystackRequest("/transaction/initialize", {
    email: input.email,
    amount: input.amountKobo,
    currency: "NGN",
    reference: input.reference,
    metadata: input.metadata,
  });
  if (!isRecord(result.data)) {
    throw new Error("Paystack returned an invalid initialization response");
  }

  const { access_code: accessCode, reference } = result.data;
  if (typeof accessCode !== "string" || typeof reference !== "string") {
    throw new Error("Paystack did not return an access code and reference");
  }
  if (reference !== input.reference) {
    throw new Error("Paystack returned a different payment reference");
  }

  return { accessCode, reference };
}

export async function verifyPaystackTransaction(reference: string): Promise<PaystackTransaction> {
  const result = await paystackRequest(
    `/transaction/verify/${encodeURIComponent(reference)}`,
  );
  if (!isRecord(result.data)) {
    throw new Error("Paystack returned an invalid verification response");
  }

  const transaction = result.data;
  if (
    typeof transaction.reference !== "string" ||
    typeof transaction.amount !== "number" ||
    typeof transaction.currency !== "string" ||
    typeof transaction.status !== "string" ||
    typeof transaction.id !== "number"
  ) {
    throw new Error("Paystack returned incomplete transaction details");
  }

  return {
    reference: transaction.reference,
    amount: transaction.amount,
    currency: transaction.currency,
    status: transaction.status,
    id: transaction.id,
  };
}
