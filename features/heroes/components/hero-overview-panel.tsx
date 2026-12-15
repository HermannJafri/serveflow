"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { App, Button, Tag } from "antd";
import { EyeOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useAccess } from "@/features/access/hooks/use-access";
import { DISCOVERY_SOURCE_LABELS, EARNINGS_LABELS, LANGUAGE_LABELS, SOURCE_LABELS, VEHICLE_LABELS, WORK_TYPE_LABELS } from "../constants";
import type { Hero } from "../types";
import { getHeroBankDetails } from "../services/heroes-service";
import { InfoGrid, Section } from "./hero-ui";

const date = (value?: string | null, withTime = false) =>
  value ? dayjs(value).format(withTime ? "DD MMM YYYY, h:mm A" : "DD MMM YYYY") : null;

const titleCase = (value?: string | null) =>
  value ? value.replaceAll("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : null;

/** Everything on record about a hero, in the blocks a person looks for it in. */
export function HeroOverviewPanel({ hero }: { hero: Hero }) {
  const { message } = App.useApp();
  const { can } = useAccess();
  const [revealed, setRevealed] = useState<Awaited<ReturnType<typeof getHeroBankDetails>> | null>(null);
  const reveal = useMutation({
    mutationFn: () => getHeroBankDetails(hero.id),
    onSuccess: setRevealed,
    onError: () => void message.error("You don't have permission to see full numbers"),
  });
  const account = revealed?.bankAccountNumber ?? hero.bankAccountNumber;
  const ifsc = revealed?.bankIfsc ?? hero.bankIfsc;
  const aadhaar = revealed?.aadhaarNumber ?? hero.aadhaarNumber;
  const masked = [account, ifsc, aadhaar].some((value) => value?.includes("•"));

  return (
    <div>
      <Section title="Personal">
        <InfoGrid
          items={[
            { label: "Full name", value: hero.name },
            { label: "Phone", value: hero.deletedAt ? hero.deletedPhone ?? hero.phone : hero.phone },
            { label: "Alternate phone", value: hero.alternatePhone },
            { label: "Email", value: hero.email },
            { label: "Gender", value: titleCase(hero.gender) },
            { label: "Date of birth", value: date(hero.dateOfBirth) },
            { label: "Father's name", value: hero.fatherName },
            { label: "Language", value: hero.language ? LANGUAGE_LABELS[hero.language] ?? hero.language : null },
          ]}
        />
      </Section>

      <Section title="Work">
        <InfoGrid
          items={[
            {
              label: "Job roles",
              value: hero.jobRoles?.length ? (
                <span style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {hero.jobRoles.map((role) => <Tag key={role.id} style={{ margin: 0 }}>{role.name}</Tag>)}
                </span>
              ) : null,
              wide: true,
            },
            { label: "Work type", value: hero.workType ? WORK_TYPE_LABELS[hero.workType] ?? hero.workType : null },
            { label: "Vehicle", value: hero.vehicleType ? VEHICLE_LABELS[hero.vehicleType] ?? hero.vehicleType : null },
            { label: "Pay", value: hero.earningsType ? EARNINGS_LABELS[hero.earningsType] ?? hero.earningsType : null },
            { label: "Bookings done", value: String(hero.totalBookings ?? 0) },
            { label: "Weekly offs worked", value: hero.worksOnWeeklyOffs?.length ? hero.worksOnWeeklyOffs.join(", ") : "Standard calendar" },
            { label: "Check-in", value: hero.canCheckInAnywhere ? "From anywhere" : "Within hub radius" },
            { label: "Team", value: hero.teamEligible === false ? "Works alone" : "Works in a day team" },
          ]}
        />
      </Section>

      <Section title="Location">
        <InfoGrid
          items={[
            { label: "City", value: hero.city?.name },
            { label: "Hub", value: hero.hub?.name },
            { label: "Pincode", value: hero.pincode },
            { label: "Address", value: [hero.addressLine1, hero.addressLine2].filter(Boolean).join(", ") || null, wide: true },
          ]}
        />
      </Section>

      <Section
        title="Payout & KYC"
        extra={can("hero.bank.reveal") && masked && !revealed ? (
          <Button size="small" icon={<EyeOutlined />} loading={reveal.isPending} onClick={() => reveal.mutate()}>Show full numbers</Button>
        ) : null}
      >
        <InfoGrid
          items={[
            { label: "Account holder", value: hero.bankAccountName },
            { label: "Account number", value: account },
            { label: "IFSC", value: ifsc },
            { label: "UPI ID", value: hero.upiId },
            { label: "Aadhaar number", value: aadhaar },
            { label: "PAN", value: hero.panNumber },
            ...(hero.bankDetailsNeedsReview ? [{ label: "Review", value: <Tag color="orange">Imported — needs review</Tag> }] : []),
          ]}
        />
      </Section>

      <Section title="Account">
        <InfoGrid
          items={[
            { label: "Signed up", value: date(hero.createdAt, true) },
            { label: "Signed up through", value: hero.onboardingSource ? SOURCE_LABELS[hero.onboardingSource] ?? hero.onboardingSource : null },
            {
              label: "Heard about us from",
              value: hero.discoverySource
                ? [DISCOVERY_SOURCE_LABELS[hero.discoverySource] ?? hero.discoverySource, hero.discoverySourceOther].filter(Boolean).join(" — ")
                : null,
            },
            { label: "Referral code", value: hero.referralCode },
            { label: "Referred by", value: hero.referredByHero ? `${hero.referredByHero.name ?? ""} (${hero.referredByHero.phone})` : "Direct" },
            { label: "Verified", value: hero.verifiedAt ? `${date(hero.verifiedAt)}${hero.verifiedBy ? ` by ${hero.verifiedBy.name}` : ""}` : null },
            ...(hero.rejectionReason ? [{ label: "Rejected because", value: hero.rejectionReason, wide: true }] : []),
            ...(hero.isBlacklisted ? [{ label: "Blacklisted", value: `${date(hero.blacklistedAt) ?? ""}${hero.blacklistReason ? ` — ${hero.blacklistReason}` : ""}`, wide: true }] : []),
          ]}
        />
      </Section>
    </div>
  );
}
