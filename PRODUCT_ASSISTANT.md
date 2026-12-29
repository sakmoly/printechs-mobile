# Product assistant

Pair this branch with the erp_analysis product assistant migration. The home
card appears for signed-in users with product lookup access on a configured
server. It stays hidden in demo mode. The server enforces each report section.

## Usage

- Search by product name, brand and description words, exact item code or
  barcode. Scan one barcode at a time. A unique exact match opens immediately.
- Select a match to see on-hand stock, quantities after sales reservations,
  the latest sale, latest purchase receipt and general selling prices where
  authorized. Tap **Sales** and then **Customer price history** to filter.
- **Landed cost** shows the receipt valuation and its voucher allocation.
  **Sell at** and **Target margin** use that valuation, in the company
  currency per stock unit. Estimates are before taxes and overhead.
- **Ask AI** routes a question to a product view. The active item supplies
  follow-up context. The microphone sends a short recording for transcription.
  Review the transcript and tap send. Only enter content approved for the
  configured provider. **Read summary** speaks the result on the device.
- **New item** drops the current selection. **Clear** removes the conversation.
  Up to 20 exchanges stay in memory on this screen. Nothing is saved to disk
  as chat history.

## Validation

Install the locked dependencies with npm ci. The native Expo packages require
a fresh device build. A JavaScript-only update cannot install them.

Run these checks with Node 22.20 or compatible.

```sh
node --experimental-strip-types --test tests/product-enquiry.test.mjs
npx tsc --noEmit
npx expo export --platform android --platform ios
```

Before rollout, verify on staging with a restricted profile and a manager.

1. Confirm the card is hidden without lookup permission. Check changing
   companies or users clears the session and refreshes capabilities.
2. Scan a barcode with leading zeros and a duplicate barcode. Check a
   zero-stock item, a missing item, an item with many transactions and a
   non-stock UOM invoice against the source documents.
3. Revoke cost access and check the valuation, receipts and margin controls.
4. With AI off, check direct search and barcode scanning. With AI on, try a
   spoken SKU, correct its transcription and ask who bought it last. Deny
   microphone or camera access and verify text still works.
5. Disconnect the network. The screen should report a failed lookup. Verify
   no synthetic financial data is displayed.