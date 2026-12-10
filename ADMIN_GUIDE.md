# Dashboard guide (for the JR Scan Process team)

Open **your-domain/admin** and sign in. On a phone, use the **Menu** button at the top.

## First day checklist

The **Overview** page shows a "Before launch" list. Work through it:

1. **Site settings → Contact details.** Add the phone, email, address, Google Maps link and embed link, then tick *Confirmed by the business*.
2. **Site settings → WhatsApp.** Enter the number with country code and digits only, e.g. `923001234567`, then tick *Confirmed*.
3. **Site settings → Business hours**, then tick *Confirmed*.
4. **Services.** Open each service, correct the text, delete or hide services you do not offer, and tick *Confirmed by JR Scan Process*.
5. **Portfolio.** Add real projects with photographs. Then hide or delete the six *Demonstration* projects.

## Orders and quotations

- New requests from the website appear in **Orders & quotes** with a reference such as `JR-261210-AB3CD`.
- Open an order to see the customer, every item with its specifications, and the attached files. Download links work for 15 minutes; open the order again for new links.
- Change the **Status** as the job moves along: New Inquiry → Under Review → Quotation Sent → Awaiting Approval → Confirmed → In Production → Ready → Completed (or Cancelled).
- To send a price, enter **Quotation amount** and an optional **Quotation note**. The customer sees them on the *Track an order* page once the status is *Quotation Sent* or later.
- **Message on tracking page** is shown to the customer. **Internal notes** are only seen by the team.
- **WhatsApp customer** opens a chat with the customer, with the status already written in.
- **Export CSV** downloads every order for Excel.

## Services

- **+ New service** creates a page at `/services/your-slug` with no coding.
- **Extra order-form fields** add questions to the order form for that service only, for example "Plate size" or "Number of colours". Choose a field type and mark it as required if needed.
- **Material** and **Finishing** options appear as buttons in the order form.
- Leave **Starting price** empty to show "Request a quote".
- Use ↑ ↓ to reorder, **Duplicate** to copy, and **Published / Hidden** to show or hide.

## Pages & sections (visual editor)

- Choose a page. The left side shows its sections and the right side shows a live preview, which you can switch between desktop and mobile.
- Drag sections, or use ↑ ↓, to reorder them. **On/Off** hides a section without deleting it.
- Click a section to edit its text, images, background (Ivory, Paper white or Carbon black) and animation.
- **Save draft** updates the preview only. Visitors see nothing until you press **Publish**.
- **Revision history** keeps every published version. *Restore to draft* brings an old version back for checking, and then you publish it.

## Media library

- Upload images (JPG, PNG, WebP, AVIF, SVG), videos (MP4, WebM) or PDFs.
- Always fill in **Alt text**. It describes the image for blind visitors and for Google.
- Put images in the **gallery** folder to show them on the Gallery page.
- **Replace file** keeps the same image everywhere it is used. The usage list shows where each file appears.

## Users

Owners can add people:

- **Owner:** everything, including users and backups.
- **Editor:** content and orders.
- **Viewer:** read-only.

Disabling a user signs them out immediately.

## Backups

Download a backup every month, and always before big changes: **Backup & export**.

## Automations (Site settings → Automations)
- **WhatsApp after order:** when a customer sends the order form, the order is saved with a reference and tracking code, and WhatsApp opens with the order already typed. The customer still presses send.
- **New-order alerts:** the dashboard checks every minute. New inquiries show as a badge on "Orders & quotes" and in the browser tab title. Click "Alert me about new orders" once to get browser notifications.
- **Auto review:** opening a "New Inquiry" moves it to "Under Review", and the customer sees this on the tracking page.
- **Status message templates:** each order status has its own WhatsApp message. You can use {name} {ref} {amount} {quote_note} {date} {business}. The "WhatsApp customer" button on an order fills in the template for its current status.
- **Photos:** any image you upload in Media and choose for a section, service or project shows on the site right away. Empty image slots show a neat placeholder until then.
- **Needs follow-up (Overview):** lists orders not opened for 2+ hours, quotations with no reply for 3+ days, jobs past the promised delivery date, and ready jobs not collected for 2+ days, each with a one-tap WhatsApp "Follow up" button.
- **Daily housekeeping (runs by itself once a day when the dashboard is opened):** removes customer uploads that were never sent with an order (after 24 h), clears expired sign-ins, and marks orders that stayed "Ready" for 14 days as "Completed".
- **Order again:** on the tracking page customers can reorder the same services with one tap.
- **Light / dark mode:** visitors switch with the sun/moon button in the menu bar; the site remembers their choice and otherwise follows their phone/computer setting.

## Newer features
- **Export orders to Excel:** Orders & quotes → **⬇ Export to Excel**. You get a real .xlsx file with every order (reference, status, date, customer, phone, services, quotation, payment, delivery, files, message). If you filter by a status first, only those orders are exported.
- **Urdu / English:** visitors switch with the **اردو / EN** button in the menu bar. Built-in text and starter content are already translated. To add or fix a translation: Site settings → **Urdu translations** → paste the exact English text and its Urdu. Anything without a translation stays in English.
- **Google reviews:** Site settings → **Google reviews**.
  - Paste your Google **review link** (Google Business Profile → "Ask for reviews" → copy link) *or* your **Place ID**. The website's **Write a Google review** button then opens Google's review box directly.
  - Upload **screenshots** of your best Google reviews; they appear in the "Google reviews" section on the home page (tap to enlarge).
  - The section hides itself until a link or a screenshot is added.
- **Social links:** Site settings → **Social media** (Facebook, Instagram, TikTok, YouTube, LinkedIn, X). Each filled link shows as an icon in the footer.
- **Mobile menu:** phones and tablets get a bottom bar — Home, Services, a big **Order** button in the middle, Work and More (About, Contact, Track order, FAQ, WhatsApp).
