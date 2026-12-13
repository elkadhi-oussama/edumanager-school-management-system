export interface InitOnlinePaymentRequest {
  transactionId: string;
  invoiceNumber: string;
  amountTnd: number;
  payerEmail: string;
  payerName: string;
  webhookUrl: string;
  successUrl: string;
  failUrl: string;
}

export interface InitOnlinePaymentResult {
  provider: string;
  providerSessionId: string;
  checkoutUrl: string;
}

export interface WebhookVerificationResult {
  valid: boolean;
  providerSessionId: string;
  providerRef: string;
  status: 'SUCCEEDED' | 'FAILED';
  amountTnd?: number;
  rawPayload: Record<string, unknown>;
}

export interface PaymentProviderAdapter {
  readonly name: string;
  isConfigured(): boolean;
  initiatePayment(req: InitOnlinePaymentRequest): Promise<InitOnlinePaymentResult>;
  verifyWebhook(
    rawBody: string,
    headers: Record<string, string | string[] | undefined>,
    parsedBody: Record<string, unknown>,
  ): WebhookVerificationResult;
}
