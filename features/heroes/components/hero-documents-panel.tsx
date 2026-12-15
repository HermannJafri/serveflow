"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Progress, Skeleton, Typography } from "antd";
import { BankOutlined, CarOutlined, CreditCardOutlined, EyeOutlined, IdcardOutlined } from "@ant-design/icons";
import { ImageUploadField } from "@/components/media/image-upload-field";
import { useAccess } from "@/features/access/hooks/use-access";
import { getApiErrorMessage } from "@/lib/utils/errors";
import type { Hero, HeroDocument } from "../types";
import { getHeroBankDetails, getHeroDocuments, removeHeroDocument, uploadHeroDocument } from "../services/heroes-service";

const { Text } = Typography;

type DocType = "AADHAR" | "PAN" | "DRIVING_LICENSE" | "BANK_PASSBOOK";
type Side = "front" | "back";

const SLOTS: { type: DocType; label: string; icon: React.ReactNode; sides: Side[]; optional?: boolean; hint: string }[] = [
  { type: "AADHAR", label: "Aadhaar card", icon: <IdcardOutlined />, sides: ["front", "back"], hint: "Identity and address proof" },
  { type: "PAN", label: "PAN card", icon: <CreditCardOutlined />, sides: ["front"], hint: "Tax identity" },
  { type: "BANK_PASSBOOK", label: "Bank passbook", icon: <BankOutlined />, sides: ["front"], hint: "Where salary is paid" },
  { type: "DRIVING_LICENSE", label: "Driving licence", icon: <CarOutlined />, sides: ["front", "back"], optional: true, hint: "Optional — not every hero rides" },
];

type DocState = "VERIFIED" | "REVIEW" | "MISSING" | "OPTIONAL";

const STATE_META: Record<DocState, { label: string; color: string }> = {
  VERIFIED: { label: "Verified", color: "var(--jf-success)" },
  REVIEW: { label: "To review", color: "var(--jf-warning)" },
  MISSING: { label: "Missing", color: "var(--jf-danger)" },
  OPTIONAL: { label: "Optional", color: "var(--jf-text-secondary)" },
};

/**
 * A hero's documents, one card each: the photos (upload, replace, remove), what
 * the hero typed for that document beside them so the two can be checked
 * against each other, and where it stands.
 */
export function HeroDocumentsPanel({ hero }: { hero: Hero }) {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const { can } = useAccess();
  const heroId = hero.id;

  const { data: docs = [], isLoading } = useQuery({
    queryKey: ["hero-documents", heroId],
    queryFn: () => getHeroDocuments(heroId),
  });

  // Account and Aadhaar numbers come masked to the last four; showing them in
  // full is its own permission (hero.bank.reveal).
  const [revealed, setRevealed] = useState<Awaited<ReturnType<typeof getHeroBankDetails>> | null>(null);
  const reveal = useMutation({
    mutationFn: () => getHeroBankDetails(heroId),
    onSuccess: setRevealed,
    onError: () => void message.error("You don't have permission to see full numbers"),
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["hero-documents", heroId] });
    // A photo can be the last thing Verify was waiting for, or what it waits for again.
    void qc.invalidateQueries({ queryKey: ["hero-profile-status", heroId] });
  };
  const upload = useMutation({
    mutationFn: ({ type, side, file }: { type: DocType; side: Side; file: File }) => uploadHeroDocument(heroId, type, side, file),
    onSuccess: () => { void message.success("Photo uploaded"); refresh(); },
    onError: (error) => void message.error(getApiErrorMessage(error, "Upload failed")),
  });
  const remove = useMutation({
    mutationFn: ({ type, side }: { type: DocType; side: Side }) => removeHeroDocument(heroId, type, side),
    onSuccess: () => { void message.success("Photo removed"); refresh(); },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not remove the photo")),
  });

  if (isLoading) return <Skeleton active paragraph={{ rows: 6 }} />;

  const byType = new Map(docs.map((doc: HeroDocument) => [doc.type, doc]));
  const stateOf = (slot: (typeof SLOTS)[number]): DocState => {
    const doc = byType.get(slot.type);
    const hasPhoto = Boolean(doc?.frontUrl || doc?.backUrl);
    if (!hasPhoto) return slot.optional ? "OPTIONAL" : "MISSING";
    return doc?.isVerified || hero.status === "VERIFIED" ? "VERIFIED" : "REVIEW";
  };
  const required = SLOTS.filter((slot) => !slot.optional);
  const done = required.filter((slot) => stateOf(slot) !== "MISSING").length;

  const details = (type: DocType, doc?: HeroDocument): [string, string | undefined][] => {
    switch (type) {
      case "AADHAR":
        return [["Aadhaar number", revealed?.aadhaarNumber ?? doc?.number ?? hero.aadhaarNumber]];
      case "PAN":
        return [["PAN number", doc?.number ?? hero.panNumber]];
      case "DRIVING_LICENSE":
        return [["Licence number", doc?.number]];
      case "BANK_PASSBOOK":
        return [
          ["Account holder", hero.bankAccountName],
          ["Account number", revealed?.bankAccountNumber ?? hero.bankAccountNumber],
          ["IFSC", revealed?.bankIfsc ?? hero.bankIfsc],
          ["UPI ID", hero.upiId],
        ];
    }
  };
  const anyMasked = [hero.aadhaarNumber, hero.bankAccountNumber, hero.bankIfsc].some((value) => value?.includes("•"));

  return (
    <div>
      <div className="hx-doc-summary">
        <Progress
          type="circle"
          size={52}
          percent={Math.round((done / required.length) * 100)}
          format={() => `${done}/${required.length}`}
          strokeColor={done === required.length ? "var(--jf-success)" : "var(--jf-warning)"}
        />
        <div style={{ flex: 1 }}>
          <Text strong>{done === required.length ? "All required documents are in" : `${required.length - done} required document${required.length - done === 1 ? "" : "s"} missing`}</Text>
          <div><Text type="secondary" style={{ fontSize: 12 }}>Aadhaar, PAN and bank passbook are needed to verify. A driving licence is optional.</Text></div>
        </div>
        {can("hero.bank.reveal") && anyMasked && !revealed ? (
          <Button icon={<EyeOutlined />} loading={reveal.isPending} onClick={() => reveal.mutate()}>Show full numbers</Button>
        ) : null}
      </div>

      <div className="hx-docs">
        {SLOTS.map((slot) => {
          const doc = byType.get(slot.type);
          const state = stateOf(slot);
          const meta = STATE_META[state];
          return (
            <div key={slot.type} className="hx-doc">
              <div className="hx-doc-head">
                <span className="hx-doc-icon">{slot.icon}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="hx-doc-title">{slot.label}</div>
                  <div className="hx-doc-sub">{slot.hint}</div>
                </div>
                <span className="hx-pill" style={{ color: meta.color, background: "color-mix(in srgb, currentColor 10%, transparent)", borderColor: "color-mix(in srgb, currentColor 25%, transparent)", fontSize: 11.5 }}>
                  <span className="hx-dot" style={{ background: meta.color }} />
                  {meta.label}
                </span>
              </div>
              <div className="hx-doc-photos">
                {slot.sides.map((side) => {
                  const url = side === "front" ? doc?.frontUrl : doc?.backUrl;
                  return (
                    <div key={side} className="hx-doc-side">
                      {slot.sides.length > 1 ? <span className="hx-doc-side-label">{side}</span> : null}
                      <ImageUploadField
                        compact
                        previewWidth={150}
                        previewHeight={96}
                        emptyLabel="Upload photo"
                        value={url}
                        onChange={(next) => {
                          // Only Remove arrives here as null; an upload goes through onUpload.
                          if (next !== null || !url) return;
                          modal.confirm({
                            title: `Remove the ${slot.label}${slot.sides.length > 1 ? ` ${side}` : ""} photo?`,
                            content: "The photo is deleted and the document is no longer verified. A required photo has to be uploaded again before Verify.",
                            okText: "Remove",
                            okButtonProps: { danger: true },
                            onOk: () => remove.mutateAsync({ type: slot.type, side }),
                          });
                        }}
                        onUpload={async (file) => {
                          const result = await upload.mutateAsync({ type: slot.type, side, file });
                          return (side === "front" ? result.frontUrl : result.backUrl) ?? "";
                        }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="hx-doc-details">
                {details(slot.type, doc).map(([label, value]) => (
                  <div key={label}>
                    <div className="hx-label">{label}</div>
                    <div className="hx-value">{value?.trim() ? value : <span className="hx-empty">Not given</span>}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
