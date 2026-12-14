# Agabus Fotoz – Bookings dashboard setup

## 1. Add the files to your website
Put these files in the SAME folder as your site's index.html (the folder you deploy to Vercel):

- agabus-config.js
- agabus-store.js
- agabus-capture.js
- bookings-dashboard.html
- bookings-dashboard.css
- bookings-dashboard.js

## 2. Connect the booking form (one small edit)
Open your **index.html** and, just before the closing `</body>` tag, add:

```html
<script src="agabus-config.js"></script>
<script src="agabus-store.js"></script>
<script src="agabus-capture.js"></script>
```

This does not change your form. When a customer presses **Send via WhatsApp** or **Send via Email**,
the booking is also saved for the dashboard.

## 3. Google Sheets (needed so customers' bookings reach YOUR dashboard)
Customers book on their own phones, so the bookings must be stored online, not on their phone.

1. Create a new Google Sheet (sheets.google.com).
2. Extensions > Apps Script. Delete the sample code and paste all of **agabus-apps-script.gs**.
3. At the top set `PIN` (same as in agabus-config.js) and check `OWNER_EMAIL`.
4. Deploy > New deployment > gear > **Web app**. Execute as **Me**, access **Anyone**. Deploy and authorize.
5. Copy the Web App URL (ends in /exec) into **agabus-config.js** as `CLOUD_URL`.
6. Redeploy your site (push to Vercel again).

## 4. Use it
Open `https://agabusfotoz1.vercel.app/bookings-dashboard.html`, enter the PIN.
Each booking has a status (New, Contacted, Deposit paid, Confirmed, Completed, Cancelled),
a deposit amount, and private notes. You get an email for each new booking.
Two bookings at the same date and time are flagged CLASH.

Change the PIN from 1234 before you share the link. The PIN stops casual visitors, and with Google Sheets
connected the booking list is only sent to someone who types the correct PIN.
