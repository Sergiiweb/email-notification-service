import { Injectable } from "@nestjs/common";

import { DeliveryInput, DeliveryProvider } from "./delivery-provider.interface";

@Injectable()
export class FakeDeliveryProvider implements DeliveryProvider {
  async send(input: DeliveryInput): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 50));

    if (input.recipientEmail.endsWith("@fail.test")) {
      throw new Error("Fake delivery provider failed for fail.test domain");
    }
  }
}
