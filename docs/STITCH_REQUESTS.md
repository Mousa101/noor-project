# Screens to design in Stitch

Written 2026-12-13. Codes such as M1 match `UI_MAPPING.md` §5.

## How to use this
1. Open the existing NOOR project in Stitch, so the new screens keep the same colours and fonts (design system "Noor Spiritual Serenity").
2. For each screen, paste the **style line** first, then the screen's prompt.
3. Export as you did before (zip). Tell me the file name and I will import it.

**Style line for phone screens (paste before every phone prompt):**
> Mobile app screen, Arabic, right-to-left, same design system as my other NOOR screens: cream background, dark emerald, soft gold accents, IBM Plex Sans Arabic for text, Amiri for Quran text only, white rounded cards, Material Symbols icons. Title in Arabic at the top with a back arrow on the right. All text in Arabic.

**Style line for admin screens (paste before every admin prompt):**
> Desktop web dashboard, 1440 px wide, Arabic, right-to-left, same colours as my NOOR app: cream background, dark emerald side menu on the right, soft gold accents, white cards and tables, IBM Plex Sans Arabic. Clear and practical, for people who work in it all day. All text in Arabic.

**Please keep in mind**
- Quran text in a design is only a sample. The app always shows its own verified text.
- Do not add hadith, tafsir or statistics as fixed text. If a design has them without a source, I have to leave them out.
- For each screen, the states listed under "Also show" matter as much as the main picture.

---

## Round 1: needed before anyone can publish a video

### Phone

**1. Upload a video: choose and describe (M1)**
> Screen "نشر مقطع جديد". Step 1 of 3 shown by a progress line. A large upright 9:16 video preview with a play button and "تغيير المقطع". Below: a title field with a counter up to 100, a description field with a counter up to 500, and topic chips to choose one: السكينة والراحة، القصص والعِبر، أدعية واستشفاء، تدبر الأحكام. A note with the limits: MP4 أو MOV، من ٥ ثوانٍ إلى ٣ دقائق، بحد أقصى ٢٠٠ ميغابايت. Bottom button "التالي".

Also show: no video chosen yet (a large "اختر مقطعاً من هاتفك" area); a video that is too long or too large, with the reason.

**2. Upload a video: ayahs and reciter (M1)**
> Screen "الآيات والقارئ". Step 2 of 3. Card to choose the surah, then "من الآية" and "إلى الآية" with plus and minus buttons, and a live preview of the chosen ayahs in Quran script. Below: who is reciting, with two choices "أنا القارئ" and "قارئ آخر"; the second one opens a name field. Bottom buttons "التالي" and "السابق".

**3. Upload a video: rights and send (M1)**
> Screen "المراجعة والإرسال". Step 3 of 3. A small summary card of the video, title, ayahs and reciter with "تعديل". Three checkboxes that must all be ticked: the video is mine or I have permission; no music or advertising; the recitation is correct to the best of my knowledge. A calm note that a reviewer checks every video before it appears. Large button "إرسال للمراجعة".

Also show: uploading with a percentage and "إلغاء"; upload interrupted with "متابعة الرفع"; sent successfully.

**4. My videos (M2)**
> Screen "مقاطعي". Filter chips with counts: الكل، قيد المعالجة، قيد المراجعة، منشور، مرفوض، محذوف. A list of cards, each with a thumbnail, title, ayah reference, date and a coloured status badge. A floating button "نشر مقطع".

Also show: nothing published yet.

**5. One of my videos (M2)**
> Screen "تفاصيل المقطع" for the owner. Video preview, title, ayahs and a large status card. This example is rejected: the reason in plain words, the reviewer's note and the date. Below, a timeline: أُرسل، عولج، رُوجع. Buttons "تقديم اعتراض" and "حذف المقطع".

Also show: waiting for review; published (with view count); removed because of copyright.

**6. Appeal (M3)**
> Screen "تقديم اعتراض". A card showing the video and the decision being appealed. A text field "لماذا ترى أن القرار غير صحيح؟" with a counter up to 1000. A note: one appeal per decision, within 30 days, read by a different reviewer. Button "إرسال الاعتراض".

Also show: appeal received; appeal accepted; appeal refused and final.

**7. Sign in to continue (M6)**
> A bottom sheet over a dimmed screen. Friendly icon, title "سجّل الدخول للمتابعة", one line saying that an account is needed to follow creators, publish and report, and that reading the Quran never needs one. Buttons "تسجيل الدخول", "إنشاء حساب" and a quiet "ليس الآن".

### Admin website

**8. Work queue**
> Page "قائمة المراجعة". Side menu: الرئيسية، المراجعة، البلاغات، الاعتراضات، صانعو المحتوى، السلاسل، المستخدمون. Four number cards at the top: بانتظار المراجعة، متأخرة عن ٢٤ ساعة، بلاغات عاجلة، اعتراضات. Below, a table: thumbnail, title, creator, ayahs, sent since, type (جديد، تعديل، اعتراض، بلاغ), priority, and "بدء المراجعة". Filters above the table.

Also show: empty queue; a row someone else is already reviewing, with their name.

**9. Review one video**
> Page "مراجعة مقطع". Three columns. Right: an upright video player with playback speed and back 5 seconds. Middle: the verified ayah text in large Quran script with the surah and numbers, and under it the title, description, reciter and topic written by the creator. Left: a checklist (correct ayahs, correct recitation, correct reciter name, no music or advertising, suitable appearance, rights are plausible), automatic checks with green or amber marks, and the creator's history. Fixed bar at the bottom: "قبول ونشر" in emerald and "رفض" in red.

Also show: the reject window, with a required list of reasons, a note the creator will see, and a separate internal note.

**10. Reports**
> Page "البلاغات". A table grouped by video: thumbnail, title, number of people who reported, main reason, a red "أولوية عليا" badge for Quran text errors, opened since, status. Opening a row shows a side panel with every report: reason, text, link and the time in the video, plus the player starting at that time. Actions: "لا مخالفة"، "إخفاء مؤقت"، "حذف المقطع".

**11. Appeals**
> Page "الاعتراضات". List on the right, details on the left: the video, the original decision with its reason and who made it, the creator's statement, and the actions "تأييد القرار" and "إلغاء القرار" with a required explanation. A notice when the signed-in person made the original decision and so cannot decide.

**12. Creators**
> Page "صانعو المحتوى". Searchable table: name, followers, published videos, rejected videos, warnings out of 3, verified or not. A side panel for one creator with their details, warnings with dates, and the actions "توثيق الحساب"، "إيقاف النشر مؤقتاً".

---

## Round 2: for accounts

**13. Edit profile (M9)**
> Screen "تعديل الملف الشخصي": round photo with "تغيير الصورة", name field, and for creators a short headline (up to 160) and a bio (up to 1000). Button "حفظ".

**14. Forgot password (M8)**
> Three small screens: enter your email; "راجع بريدك" with resend after a countdown; choose a new password with a strength hint. Also: confirm your email after registering.

**15. Keep my phone's data (M7)**
> Screen "بياناتك على هذا الهاتف" shown once after signing in: how many saved ayahs, videos and reading days were found, and the choice "ضمّها إلى حسابي" or "البدء ببيانات الحساب".

**16. Delete account (M10)**
> Screen "حذف الحساب": plainly lists what is deleted and what stays on the phone, asks for the password, and has a red button. Google Play requires this screen.

**17. Start a khatmah**
> Screen "ختمة جديدة": choose the number of days (٣٠، ٦٠، ٩٠ or a custom number), start from the beginning or from the current page, see the daily pages and expected finish date, and an optional daily reminder time. The profile and Quran journey screens show a khatmah, but no screen starts one.

---

## Round 3: smaller pieces

- **18. Go to (M11):** a sheet over the Mushaf to jump by surah, juz, hizb or page; a second sheet listing bookmarks; a third for text size.
- **19. Choose a city by hand (M14):** search with a list, for people who do not share their location.
- **20. Calculation method, Asr method and adhan voice (M14):** three simple choice lists.
- **21. Downloads (M15):** what is stored on the phone, how much space it takes, delete one or all.
- **22. Error screens:** one friendly "no connection" screen and one "something went wrong" screen, used everywhere.
- **23. Legal pages (M20):** one plain reading page for privacy, terms and publishing rules. The texts themselves must come from you or a lawyer.
- **24. Copyright claim (M4):** a form for rights-holders: who they are, which video, what they own, and a signed statement.

## Questions only you can answer
1. **"الأوراد" tab on a creator's page:** what should it contain?
2. **"تلاوات خاشعة فقط" filter:** who decides which videos are in it: the creator or the reviewer?
3. **"تدبر الآية" button:** should people be able to write private notes on an ayah?
4. **How many reports hide a video automatically** until someone looks at it? I suggest 5 different people.
