import { ServiceUnavailableException } from '@nestjs/common';
import * as crypto from 'crypto';
import {
  InitOnlinePaymentRequest,
  InitOnlinePaymentResult,
  PaymentProviderAdapter,
  WebhookVerificationResult,
} from './payment-provider.interface';

export class KonnectTunisiaProvider implements PaymentProviderAdapter {
  readonly name = 'konnect';

  isConfigured(): boolean {
    return Boolean(process.env.KONNECT_API_KEY && process.env.KONNECT_RECEIVER_WALLET_ID);
  }

  async initiatePayment(req: InitOnlinePaymentRequest): Promise<InitOnlinePaymentResult> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Online payment provider (Konnect Tunisia) is not configured. Please set KONNECT_API_KEY and KONNECT_RECEIVER_WALLET_ID.',
      );
    }

    const baseUrl = process.env.KONNECT_BASE_URL ?? 'https://api.sandbox.konnect.network/api/v2';
    const response = await fetch(`${baseUrl}/payments/init-payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.KONNECT_API_KEY!,
      },
      body: JSON.stringify({
        receiverWalletId: process.env.KONNECT_RECEIVER_WALLET_ID,
        token: 'TND',
        amount: Math.round(req.amountTnd * 1000), // TND millimes
        type: 'immediate',
        description: `EduManager Invoice ${req.invoiceNumber}`,
        orderId: req.transactionId,
        webhook: req.webhookUrl,
        successUrl: req.successUrl,
        failUrl: req.failUrl,
        email: req.payerEmail,
      }),
    });

    if (!response.ok) {
      throw new ServiceUnavailableException('Payment gateway failed to initialize transaction');
    }

    const data = (await response.json()) as { paymentRef: string; payUrl: string };
    return {
      provider: this.name,
      providerSessionId: data.paymentRef,
      checkoutUrl: data.payUrl,
    };
  }

  verifyWebhook(
    rawBody: string,
    headers: Record<string, string | string[] | undefined>,
    parsedBody: Record<string, unknown>,
  ): WebhookVerificationResult {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET;
    if (!secret) {
      return {
        valid: false,
        providerSessionId: String(parsedBody.payment_ref ?? ''),
        providerRef: String(parsedBody.transaction_id ?? ''),
        status: 'FAILED',
        rawPayload: parsedBody,
      };
    }

    const sigHeader = headers['x-webhook-signature'] ?? headers['x-konnect-signature'];
    const receivedSig = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
    if (!receivedSig) {
      return {
        valid: false,
        providerSessionId: String(parsedBody.payment_ref ?? ''),
        providerRef: String(parsedBody.transaction_id ?? ''),
        status: 'FAILED',
        rawPayload: parsedBody,
      };
    }

    const expectedSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const a = Buffer.from(receivedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    const sigMatch = a.length === b.length && crypto.timingSafeEqual(a, b);

    const status = String(parsedBody.status ?? '').toUpperCase() === 'COMPLETED' ? 'SUCCEEDED' : 'FAILED';
    return {
      valid: sigMatch,
      providerSessionId: String(parsedBody.payment_ref ?? parsedBody.providerSessionId ?? ''),
      providerRef: String(parsedBody.transaction_id ?? parsedBody.providerRef ?? ''),
      status,
      amountTnd: parsedBody.amount ? Number(parsedBody.amount) / 1000 : undefined,
      rawPayload: parsedBody,
    };
  }
}
