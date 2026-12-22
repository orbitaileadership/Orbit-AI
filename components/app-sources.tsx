"use client";

import { googleConfigured, googleDriveConfigured } from "@/lib/connectors/google-drive";
import { notionSignInConfigured } from "@/lib/connectors/notion-client";
import { oneDriveConfigured } from "@/lib/connectors/onedrive";
import type { MailTarget } from "./mail-dialog";
import type { ConnectedApp } from "./tools-menu";

// "Add from apps": where a file can come from (GitHub, Google Drive, OneDrive, mail, calendars, Notion, Zotero and, in
// the four chats only, YouTube). Moved unchanged from app/chat/chat-app.tsx by #146 PR 8b so Orbit lists the same
// sources through the same dialogs. Orbit passes youtube: false (D6: Orbit doesn't watch videos).

export type AppDialog = "github" | "onedrive" | "notion" | "zotero" | "youtube";

export function appSources(o: { open: (dialog: AppDialog) => void; mail: (target: NonNullable<MailTarget>) => void; googleDrive: () => void; youtube: boolean }): ConnectedApp[] {
  const msSetup = oneDriveConfigured ? undefined : "Needs NEXT_PUBLIC_MICROSOFT_CLIENT_ID";
  const googleSetup = googleConfigured ? undefined : "Needs NEXT_PUBLIC_GOOGLE_CLIENT_ID";
  return [
    { id: "github", group: "Files", name: "GitHub", hint: "Code from a repository", onPick: () => o.open("github") },
    { id: "google-drive", group: "Files", name: "Google Drive", hint: "Docs, Sheets, Slides, PDFs", onPick: o.googleDrive, setup: googleDriveConfigured ? undefined : "Needs Google Drive keys" },
    { id: "onedrive", group: "Files", name: "OneDrive", hint: "Western or personal files", onPick: () => o.open("onedrive"), setup: msSetup },
    { id: "outlook", group: "Mail & calendar", name: "Outlook", hint: "Search and add emails", onPick: () => o.mail({ kind: "mail", source: "outlook" }), setup: msSetup },
    { id: "outlook-calendar", group: "Mail & calendar", name: "Outlook Calendar", hint: "Your upcoming events", onPick: () => o.mail({ kind: "calendar", source: "outlook" }), setup: msSetup },
    { id: "gmail", group: "Mail & calendar", name: "Gmail", hint: "Search and add emails", onPick: () => o.mail({ kind: "mail", source: "gmail" }), setup: googleSetup },
    { id: "google-calendar", group: "Mail & calendar", name: "Google Calendar", hint: "Your upcoming events", onPick: () => o.mail({ kind: "calendar", source: "google" }), setup: googleSetup },
    { id: "notion", group: "Notes & research", name: "Notion", hint: "Pages and databases", onPick: () => o.open("notion"), setup: notionSignInConfigured ? undefined : "Needs NEXT_PUBLIC_NOTION_CLIENT_ID" },
    { id: "zotero", group: "Notes & research", name: "Zotero", hint: "References, abstracts, notes", onPick: () => o.open("zotero") },
    ...(o.youtube ? [{ id: "youtube", group: "Notes & research" as const, name: "YouTube", hint: "Ask about a video (Gemini)", onPick: () => o.open("youtube") }] : []),
  ];
}
