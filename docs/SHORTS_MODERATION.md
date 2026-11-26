# Quran Shorts — Publishing & Moderation

Owner: Shorts & Moderation lead · Updated 2026-11-26
Designed screens: 16, 17, 18, 19, 20, 21, 22. **No design yet** for upload (M1), my submissions (M2), appeals (M3), copyright form (M4) or any admin screen (UI_MAPPING §5.1).

## 1. Invariants
1. Only **registered**, email-confirmed, non-suspended users can upload.
2. Every upload goes through **automated validation**, then **human review**. Nothing is auto-published.
3. **Only `Published` shorts are visible to the public.** This is enforced in two places:
   - **Query layer:** every public read uses a `PublishedShorts` query specification (`Status = Published AND RemovedAt IS NULL`). Architecture tests forbid public handlers from querying `Shorts` without it.
   - **Media layer:** files live in **private** storage. Playback uses **short-lived signed URLs** (≤ 10 min) that the API issues only for published shorts. The owner and moderators can also get URLs for their own or queued items.
4. Media is never stored in SQL Server. SQL holds only metadata and storage keys.
5. Every state change writes an append-only `ModerationAction` with actor, reason and timestamp.
6. Each short must reference a **valid verse range** (`FromVerseId..ToVerseId`), validated through `IQuranCatalog`. The verse text shown beside a short always comes from the Quran module, never from creator input.

## 2. State machine

```
            create upload session
                    │
              [AwaitingUpload] ──(expires 24h)──► [Abandoned]
                    │ client PUTs file to quarantine, calls /complete
                    ▼
              [Processing]  (Worker: validate → scan → probe → transcode → thumbnails)
               │        │
      failure  │        │ success
               ▼        ▼
   [ProcessingFailed]  [PendingReview] ◄──────────────┐
    (reason to creator)    │  moderator claims (lock 30 min)
                           ▼                            │
                    ┌──────┴───────┐                    │
                 approve         reject(reason)         │
                    │              │                    │
                    ▼              ▼                    │
               [Approved]      [Rejected] ──appeal──► [PendingReview(appeal)]
      (Worker promotes assets,     │                    │  decided by a DIFFERENT moderator
       warms CDN, fans out)        └─ appeal denied ─► [Rejected(final)]
                    ▼
               [Published] ──report/claim upheld──► [Removed] ──appeal──► [PendingReview(appeal)] → [Published] | [Removed(final)]
                    │
                    └── creator withdraws ──► [Withdrawn]
Any non-terminal state ── creator deletes ──► [Withdrawn]   (assets purged after retention, D-08)
```

Editing the metadata or verse range of a `Published` short creates a **new revision** that goes through `PendingReview`. The published revision stays live until the new one is approved. A video file cannot be replaced; the creator must upload a new short.

## 3. Upload pipeline

### 3.1 Create upload session
`POST /api/v1/shorts/uploads` (Idempotency-Key)
```json
{ "fileName": "clip.mp4", "contentType": "video/mp4", "sizeBytes": 48211234,
  "declaredDurationSec": 52,
  "title": "…", "description": "…",
  "verseRange": { "from": "2:186", "to": "2:186" },
  "reciterId": 12, "topicIds": [3], "language": "ar",
  "rightsConfirmation": true }
```
Server checks:
- Account eligibility.
- Quotas: ≤ 10 uploads/day and ≤ 3 concurrently in processing or pending (configurable).
- Declared type, size and duration against limits (D-03 defaults: MP4/MOV, H.264/HEVC + AAC, ≤ 200 MB, 5–180 s, ≤ 1080×1920).
- Verse range validity.
- Rights confirmation is present.

It creates `Short(AwaitingUpload)` + `MediaAsset(kind=Original, container=quarantine)` and returns:
```json
{ "shortId": "…", "upload": { "method": "PUT", "url": "<pre-signed>", "headers": {"Content-Type":"video/mp4"}, "expiresAt": "…" } }
```
The pre-signed URL is single-object, write-only, expires in 15 min, and is bound to the content type and an exact content-length (or a max-size policy). The object key is server-generated (`quarantine/{yyyy}/{mm}/{shortId}/original`), never user-supplied.

### 3.2 Complete
`POST /api/v1/shorts/{id}/upload-complete`. The server performs a `HEAD` on the object to verify existence and size, moves the short to `Processing`, and enqueues `ProcessShortMediaJob` through the outbox.

### 3.3 Worker processing (`Noor.Worker`, Hangfire queue `media`, isolated container)
1. **Magic-byte sniff.** The real container must be MP4/MOV; rejects polyglots and mismatched extensions.
2. **Malware scan** (ClamAV or a provider-native scanner, D-05).
3. **ffprobe** in a sandbox with a time limit: duration, codecs, resolution, frame rate, stream count, and checks for no attachment or data streams and no external references.
4. **Transcode** with ffmpeg (resource-limited, no network): HLS 360p/540p/720p(/1080p), an AAC audio rendition, a poster plus 3 thumbnails. **All metadata is stripped** (GPS, device).
5. Write outputs to `processed-private/{shortId}/…`. Record `MediaAsset` rows with checksums.
6. Run automated signals and store them for the moderator (never auto-decide): loudness, black or silent frames, perceptual hash for duplicate detection (D-05), audio-fingerprint duplicate check against existing shorts.
7. On success, move to `PendingReview`. On failure, move to `ProcessingFailed` with a creator-safe reason code (for example `media.unsupported_codec`, `media.too_long`, `media.malware_detected`). The quarantine original is deleted 24 h after processing either way.

### 3.4 Approval and publication
- `Approve` sets `Approved`. A Worker job then makes the renditions servable: either copies them to the `content-shorts` CDN origin with a token-auth path, or keeps them private and issues signed CDN URLs (D-01). It then sets `Published` + `PublishedAt` and raises `ShortPublished`.
- `ShortPublished` triggers a notification to followers who enabled notify-on-publish, adds the short to the creator's counters and makes it eligible for feeds.

## 4. Moderation review

| Element | Detail |
|---|---|
| Queue ordering | Appeals and reports flagged `QuranTextError` first, then FIFO by `SubmittedAt`. SLA target 24 h (D-04). |
| Claiming | A moderator claims an item, which takes a 30-min lock (`ReviewLock`) so two moderators don't review the same short |
| Review view (admin) | Player, **canonical verse text from the Quran module** beside the creator's title and description, reciter attribution, automated signals, creator history and strikes, prior moderation actions |
| Checklist | Correct verse range shown; recitation accuracy (no lahn jali); correct attribution of reciter and tafsir; no music or ads; dignified presentation; rights plausible |
| Decision | `Approve`, or `Reject(reasonCode, note)`. A reason is mandatory. The note is visible to the creator. An optional internal note is not. |
| Rejection reason codes | `quran_text_error`, `recitation_error`, `wrong_verse_reference`, `misattributed_reciter`, `tafsir_unsupported`, `music_or_instruments`, `inappropriate_content`, `copyright`, `low_quality`, `spam`, `other` |

## 5. Reports (screen 22)
- `POST /api/v1/reports` takes `{targetType:"Short", targetId, reason, details≤400, attachmentIds[], linkUrl?, positionSec}`.
- Reasons follow the designed categories: `QuranTextError` (high priority), `TafsirOrAttributionError`, `CopyrightOrMisattributedRecitation`, `Inappropriate`, `Other`.
- Attachments are PNG/JPG ≤ 5 MB (per the design). They are uploaded through a pre-signed URL to `quarantine/reports/`, then scanned and re-encoded by the Worker.
- Duplicate reports by the same user on the same target are merged. Reports are grouped into a `ReportCase` per target.
- **Auto-restrict (D-04):** when a case reaches N distinct reporters with account age ≥ 7 days (default N=5), or any `QuranTextError` report comes from a verified creator or staff, the short moves to `Published + Restricted` (hidden from feeds, still reachable by direct link) until reviewed. Removal is always a human decision.
- Outcomes: `Dismissed`, `ContentRemoved`, `ContentEdited` (creator asked to resubmit). The reporter receives an outcome notification without moderator identity.

## 6. Copyright claims
- In-app (registered): the "IP / misattributed recitation" reason creates a `CopyrightClaim` in addition to a report.
- Rights-holders without an account use a public web form (M4, D-17). Email verification is required. The form collects claimant identity, the work, an ownership statement, a good-faith declaration and a signature.
- Valid claim: the short is `Removed(reason=copyright)`, the creator is notified with the claim summary (claimant contact redacted unless required), and the creator gets a **strike**.
- Counter-notice: the creator files an `Appeal(type=CopyrightCounterNotice)`. A Super Admin or Content Moderator decides. Legal escalation is outside the app.
- Repeat-infringer policy: 3 active strikes in 12 months means upload privileges are suspended (D-28).

## 7. Appeals
- The owner may appeal **once** per decision within **30 days** of a `Rejected` or `Removed` state.
- `POST /api/v1/appeals {targetType:"ShortDecision", moderationActionId, statement≤1000}`.
- The appeal re-enters the queue with priority. The decider **must differ** from the original decider (enforced in the domain).
- Outcome `Upheld` (final) or `Overturned`: Rejected → Published, or Removed → Published. Overturning a copyright removal also removes the strike.

## 8. Notifications to creators
| Event | Channel |
|---|---|
| Processing failed (reason) | Push + inbox |
| Approved / published | Push + inbox |
| Rejected (reason code + note) | Push + inbox; visible on the submission detail (M2) |
| Removed (reason) / restricted | Push + inbox |
| Appeal decision | Push + inbox |
| Strike issued / upload privilege suspended | Inbox + email |

## 9. Data retention
| Item | Retention |
|---|---|
| Quarantine originals | Deleted ≤ 24 h after processing |
| Rejected / withdrawn renditions | 30 days (appeal window), then purged |
| Removed renditions | 90 days, or longer while under legal hold (D-08) |
| ModerationActions, reports, claims, appeals | 3 years (pseudonymized after account deletion) |

## 10. Security checklist
- Uploads go straight to storage through pre-signed URLs, so the API never proxies video bytes.
- Server-generated object keys. A CORS policy on the bucket that allows PUT only from app origins (mobile needs none).
- ffmpeg/ffprobe run with a pinned version, no network, CPU, memory and time limits, a non-root user and a read-only root filesystem. Only whitelisted demuxers and protocols (`-protocol_whitelist file`).
- No user-supplied HTML. Titles and descriptions are plain text, length-limited, and normalized (Unicode NFC, control characters stripped).
- Signed playback URLs are tied to the short ID and expire. Downloads for offline use get a separate URL with `purpose=download` and the same rules.
