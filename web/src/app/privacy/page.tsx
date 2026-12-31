"use client";

import React from "react";
import { useLang } from "@/components/providers";
import { PageHeader } from "@/components/ui";

export default function PrivacyPage() {
  const { lang } = useLang();
  const hi = lang === "hi";
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-6 py-12 lg:px-8">
      <PageHeader
        eyebrow={lang === "mr" ? "डेटा आणि गोपनीयता" : hi ? "डेटा और गोपनीयता" : "Privacy"}
        title={lang === "mr" ? "गोपनीयता धोरण" : hi ? "गोपनीयता सूचना" : "Privacy Policy"}
        subtitle={
          hi
            ? "हम क्या उपयोग करते हैं, क्या छिपाते हैं, और आप अपना डेटा कैसे हटा सकते हैं।"
            : "A plain-language summary of what we handle, what we never collect, and how to delete your data."
        }
      />

      <div className="fl-card space-y-6 p-6 text-sm leading-relaxed text-fg-muted">
        <section className="space-y-2">
          <h2 className="font-heading text-base font-semibold text-fg">
            {hi ? "1. हम क्या जाँचते हैं (और क्या नहीं)" : "1. What we check (and what we never collect)"}
          </h2>
          <p>
            {hi
              ? "हम केवल वही सामग्री जाँचते हैं जिसे आप पेस्ट करते हैं या जिसकी आप अनुमति देते हैं। हम सेव किए गए कॉन्टैक्ट्स के SMS अपलोड नहीं करते, कॉल ऑडियो रिकॉर्ड नहीं करते, पूरे ईमेल स्टोर नहीं करते और लाइव कॉलर लोकेशन का दावा नहीं करते।"
              : "We process only what you paste or explicitly allow. We never upload messages from saved contacts, never record call audio, never store full email bodies, and never claim to know a caller's live location."}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-base font-semibold text-fg">
            {hi ? "2. संवेदनशील जानकारी की सुरक्षा" : "2. Masking sensitive details"}
          </h2>
          <p>
            {hi
              ? "विश्लेषण से पहले OTP, कार्ड नंबर, बैंक खाता नंबर, आधार और PAN जैसे मान छिपा दिए जाते हैं। कनेक्ट किए गए टोकन और विश्वसनीय कॉन्टैक्ट नंबर एन्क्रिप्टेड रूप में रखे जाते हैं।"
              : "Values like OTPs, card numbers, account numbers, Aadhaar, and PAN are masked before analysis. Connected tokens and trusted contact phone numbers are stored encrypted."}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-base font-semibold text-fg">
            {hi ? "3. नियंत्रण और डेटा हटाना" : "3. Your controls and deletion"}
          </h2>
          <p>
            {hi
              ? "आप सेटिंग्स पेज से कभी भी अपनी अनुमतियाँ बदल सकते हैं, Gmail डिस्कनेक्ट कर सकते हैं या अपना सभी सहेजा गया डेटा हटा सकते हैं।"
              : "You can change permissions, disconnect Gmail, or delete all stored personal data anytime from Settings."}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-heading text-base font-semibold text-fg">
            {hi ? "4. महत्वपूर्ण सीमाएँ" : "4. Important note"}
          </h2>
          <p>
            {hi
              ? "कोई भी जाँच सुरक्षा की पूरी गारंटी नहीं दे सकती। अगर पैसे चले गए हैं, तो तुरंत 1930 पर कॉल करें और cybercrime.gov.in पर आधिकारिक शिकायत दर्ज करें।"
              : "No check can guarantee safety. If money has left your account, call 1930 right away and file an official complaint at cybercrime.gov.in."}
          </p>
        </section>
      </div>
    </div>
  );
}
