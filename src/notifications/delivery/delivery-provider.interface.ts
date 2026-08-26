export const DELIVERY_PROVIDER = Symbol("DELIVERY_PROVIDER");

export type DeliveryInput = {
  notificationId: string;
  recipientEmail: string;
  subject: string;
  idempotencyKey: string;
};

export interface DeliveryProvider {
  send(input: DeliveryInput): Promise<void>;
}
