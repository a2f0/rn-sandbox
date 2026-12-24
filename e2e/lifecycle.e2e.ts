import { by, device, element, expect, waitFor } from 'detox';

describe('App lifecycle', () => {
  beforeAll(async () => {
    await device.launchApp({ newInstance: true });
  });

  it('keeps its state after returning from the background', async () => {
    const row = 'roundtrip-case-sync-string';
    await waitFor(element(by.id('roundtrip-summary')))
      .toExist()
      .withTimeout(60000);
    await element(by.id(row)).tap();
    await expect(element(by.id(`${row}-description`))).toBeVisible();

    await device.sendToHome();
    await device.launchApp({ newInstance: false });

    await expect(element(by.id(`${row}-description`))).toBeVisible();
    await element(by.id(row)).tap();
    await expect(element(by.id(`${row}-description`))).not.toExist();
  });
});
