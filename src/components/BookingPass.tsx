"use client";

import { Home, MapPin, MessageCircle, Printer, RotateCcw, Scissors, Sparkles } from "lucide-react";
import { SHOP_CONFIG } from "@/lib/config";
import { formatINR, formatReadableDate, formatSlotEndLabel, formatSlotLabel } from "@/lib/time";
import type { BookingRecord } from "@/lib/types";
import { BrandLogo } from "./BrandLogo";

interface BookingPassProps {
  booking: BookingRecord;
  isSimulated: boolean;
  hasLogo?: boolean;
  onBookAnother: () => void;
}

/** Deterministic retro barcode bars generated from booking referenceCode */
function TicketBarcode({ value, vertical = false }: { value: string; vertical?: boolean }) {
  const bars: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    bars.push((code % 3) + 1, ((code >> 2) % 2) + 1, ((code >> 4) % 3) + 1, 1);
  }
  const total = bars.reduce((s, b) => s + b + 1, 0);

  let cursor = 0;
  return (
    <svg
      viewBox={`0 0 ${total} 44`}
      className={vertical ? "h-28 w-10" : "h-11 w-full max-w-[210px]"}
      preserveAspectRatio="none"
      aria-label={`Barcode ${value}`}
    >
      {bars.map((w, idx) => {
        const x = cursor;
        cursor += w + 1;
        return (
          <rect
            key={idx}
            x={x}
            y={0}
            width={w}
            height={44}
            fill="currentColor"
            opacity={idx % 2 === 0 ? 1 : 0.92}
          />
        );
      })}
    </svg>
  );
}

export function BookingPass({
  booking,
  isSimulated,
  hasLogo = false,
  onBookAnother,
}: BookingPassProps) {
  const startLabel = formatSlotLabel(booking.startSlot);
  const endLabel = formatSlotEndLabel(booking.startSlot, booking.durationMinutes);
  const readableDate = formatReadableDate(booking.bookingDate);
  const photoCount = booking.referencePhotos?.length ?? 0;

  const arrivalInstruction = booking.homeAddress
    ? "Please be ready 5 minutes before the appointment time; the appointment is a home visit."
    : "Please arrive 5 minutes early and show this booking confirmation at the shop.";

  const waText = encodeURIComponent(
    `Hi ${SHOP_CONFIG.brandName}, here are my appointment details.\nShop: ${SHOP_CONFIG.brandName}, ${SHOP_CONFIG.location}\nBooking ID: ${booking.referenceCode}\nService: ${booking.serviceName}\nCustomer: ${booking.customerName}\nDate: ${readableDate}\nTime: ${startLabel} – ${endLabel} IST\nAmount paid: ${formatINR(booking.amountInr)}${
      booking.homeAddress
        ? `\nAddress (home visit): ${booking.homeAddress}`
        : `\nShop address: ${SHOP_CONFIG.address}`
    }${photoCount > 0 ? `\nReference photos: ${photoCount}` : ""}\n${arrivalInstruction}`
  );

  return (
    <div id="booking-pass" className="mx-auto max-w-3xl scroll-mt-2 px-4 py-8 sm:py-12">
      {/* Banner above ticket */}
      <div className="no-print mb-6 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-1.5 font-mono text-xs uppercase tracking-[0.2em] text-[var(--accent-primary)]">
          <Sparkles className="h-3.5 w-3.5" />
          Booking Confirmed • Payment Received
        </span>
        <h2 className="mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
          Your appointment is confirmed.
        </h2>
        <p className="mt-1.5 font-mono text-xs uppercase tracking-wider text-[var(--text-muted)]">
          {isSimulated
            ? "Razorpay Test Mode • Test Payment Receipt"
            : "Payment Verified via Razorpay • Receipt"}
        </p>
      </div>

      {/* FUNKY MOVIE-THEATRE STYLE TICKET */}
      <div className="print-pass relative mx-auto overflow-hidden rounded-2xl border-2 border-[var(--ticket-ink)] bg-[var(--ticket-paper)] text-[var(--ticket-ink)] shadow-[0_24px_80px_var(--ticket-shadow)]">
        {/* Top retro cinema ribbon */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-[var(--ticket-ink)] bg-[var(--ticket-ink)] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-[0.2em] text-[var(--ticket-paper)] sm:px-6">
          <span className="inline-flex items-center gap-1.5">
            <span>★</span>
            APPOINTMENT
            <span>★</span>
          </span>
          <span className="hidden sm:inline">BMT LIFEPRINT • SHILLONG</span>
          <span>ID: {booking.referenceCode}</span>
        </div>

        {/* Main Ticket Split: Left Feature Body | Tear-Off Stub */}
        <div className="relative flex flex-col sm:flex-row">
          {/* LEFT: Main Cinema Admission Body */}
          <div className="relative flex-1 p-5 sm:p-7">
            {/* Subtle retro ink stamp */}
            <div className="pointer-events-none absolute right-4 top-4 rotate-[-11deg] rounded-md border-2 border-[var(--ticket-ink)]/70 px-2.5 py-1 text-center font-mono text-xs font-black uppercase leading-none tracking-[0.14em] text-[var(--ticket-ink)]/75">
              <div>PAID</div>
              <div className="mt-1 text-[0.68rem] tracking-[0.2em]">CONFIRMED</div>
            </div>

            {/* Brand mark in crisp dark ink for light paper ticket */}
            <div className="mb-4 flex items-center gap-3">
              <BrandLogo compact hasLogo={hasLogo} variant="dark" />
              <div className="h-7 w-px bg-[var(--ticket-ink)]/20" />
              <div className="font-mono text-xs uppercase leading-tight tracking-widest text-[var(--ticket-ink)]/70">
                <div>Booking Confirmation</div>
                <div className="font-bold text-[var(--ticket-ink)]">{SHOP_CONFIG.location}</div>
              </div>
            </div>

            {/* Feature Title */}
            <div className="border-y-2 border-[var(--ticket-ink)] py-3.5">
              <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[var(--ticket-ink)]/60">
                Service
              </p>
              <h3 className="mt-1 pr-20 text-2xl font-black uppercase tracking-tight text-[var(--ticket-ink)] sm:text-3xl">
                {booking.serviceName}
              </h3>
            </div>

            {/* Showtime Metadata Grid */}
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div className="rounded-lg border border-[var(--ticket-ink)]/25 bg-white/60 px-3 py-2.5">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ticket-ink)]/55">
                  Date
                </p>
                <p className="mt-1 font-mono font-bold text-[var(--ticket-ink)]">{readableDate}</p>
              </div>

              <div className="rounded-lg border border-[var(--ticket-ink)]/25 bg-white/60 px-3 py-2.5">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ticket-ink)]/55">
                  Time (IST)
                </p>
                <p className="mt-1 font-mono font-bold text-[var(--ticket-ink)]">{startLabel}</p>
                <p className="font-mono text-xs text-[var(--ticket-ink)]/65">
                  to {endLabel} ({booking.durationMinutes} min)
                </p>
              </div>

              <div className="col-span-2 rounded-lg border border-[var(--ticket-ink)]/25 bg-white/60 px-3 py-2.5 sm:col-span-1">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ticket-ink)]/55">
                  Booking ID
                </p>
                <p className="mt-1 font-mono text-base font-black tracking-wider text-[var(--ticket-ink)]">
                  {booking.referenceCode}
                </p>
              </div>
            </div>

            {/* Guest + Location */}
            <div className="mt-4 space-y-2 border-t border-dashed border-[var(--ticket-ink)]/30 pt-3.5 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ticket-ink)]/60">
                  Customer
                </span>
                <span className="font-semibold text-[var(--ticket-ink)]">
                  {booking.customerName}{" "}
                  <span className="font-mono font-normal text-[var(--ticket-ink)]/70">
                    (+91 {booking.whatsappNumber})
                  </span>
                </span>
              </div>

              <div className="flex items-start justify-between gap-3">
                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-bold uppercase tracking-wider text-[var(--ticket-ink)]/60">
                  {booking.homeAddress ? (
                    <>
                      <Home className="h-3.5 w-3.5" /> Home Visit
                    </>
                  ) : (
                    <>
                      <MapPin className="h-3.5 w-3.5" /> Location
                    </>
                  )}
                </span>
                <span className="text-right text-sm font-medium text-[var(--ticket-ink)]">
                  {booking.homeAddress || SHOP_CONFIG.address}
                </span>
              </div>

              {booking.styleNote && (
                <div className="flex items-start justify-between gap-3">
                  <span className="shrink-0 font-mono text-xs font-bold uppercase tracking-wider text-[var(--ticket-ink)]/60">
                    Style Note
                  </span>
                  <span className="text-right text-sm text-[var(--ticket-ink)]/85">
                    {booking.styleNote}
                  </span>
                </div>
              )}
            </div>

            {/* Reference Haircut Photos */}
            {photoCount > 0 && (
              <div className="mt-4 border-t border-dashed border-[var(--ticket-ink)]/30 pt-3.5">
                <p className="mb-2 font-mono text-xs font-bold uppercase tracking-wider text-[var(--ticket-ink)]/60">
                  Reference Photos ({photoCount}/3)
                </p>
                <div className="flex gap-2">
                  {booking.referencePhotos.map((src, idx) => (
                    <div
                      key={idx}
                      className="h-16 w-16 overflow-hidden rounded-lg border-2 border-[var(--ticket-ink)] bg-[var(--ticket-ink)]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={src}
                        alt={`Reference cut ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* PERFORATED TEAR-OFF DIVIDER + SCALLOPED NOTCHES */}
          <div className="relative flex items-center justify-center sm:w-0">
            {/* Desktop top/bottom notches */}
            <span className="no-print absolute -top-4 left-1/2 hidden h-8 w-8 -translate-x-1/2 rounded-full bg-[var(--bg-canvas)] sm:block" />
            <span className="no-print absolute -bottom-4 left-1/2 hidden h-8 w-8 -translate-x-1/2 rounded-full bg-[var(--bg-canvas)] sm:block" />
            {/* Mobile left/right notches */}
            <span className="no-print absolute -left-4 top-1/2 h-8 w-8 -translate-y-1/2 rounded-full bg-[var(--bg-canvas)] sm:hidden" />
            <span className="no-print absolute -right-4 top-1/2 h-8 w-8 -translate-y-1/2 rounded-full bg-[var(--bg-canvas)] sm:hidden" />

            {/* Perforated line */}
            <div className="w-full border-t-2 border-dashed border-[var(--ticket-ink)]/50 sm:h-full sm:w-0 sm:border-l-2 sm:border-t-0" />
          </div>

          {/* RIGHT: Tear-Off Stub with Price & Barcode */}
          <div className="flex shrink-0 flex-row items-center justify-between gap-4 bg-[var(--ticket-stub)] p-5 sm:w-[215px] sm:flex-col sm:justify-between sm:p-5 sm:text-center">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1 font-mono text-xs font-bold uppercase tracking-wider text-[var(--ticket-ink)]/60">
                <Scissors className="h-3.5 w-3.5" />
                Summary
              </div>
              <div className="rounded-xl border-2 border-[var(--ticket-ink)] bg-[var(--ticket-ink)] px-4 py-2.5 text-[var(--ticket-paper)]">
                <p className="font-mono text-xs uppercase tracking-wider opacity-75">Amount Paid</p>
                <p className="font-mono text-2xl font-black tabular-nums leading-tight sm:text-3xl">
                  {formatINR(booking.amountInr)}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-end gap-2 sm:items-center">
              <TicketBarcode value={booking.referenceCode} />
              <p className="font-mono text-sm font-bold tracking-[0.16em] text-[var(--ticket-ink)]">
                {booking.referenceCode}
              </p>
              <p className="text-center font-mono text-xs uppercase tracking-wider text-[var(--ticket-ink)]/60">
                {booking.homeAddress
                  ? "Be ready 5 minutes before your appointment"
                  : "Arrive 5 minutes early • Show this confirmation"}
              </p>
            </div>
          </div>
        </div>

        {/* Bottom cinema ribbon */}
        <div className="flex items-center justify-between gap-2 border-t-2 border-[var(--ticket-ink)] bg-[var(--ticket-ink)] px-5 py-2 font-mono text-xs uppercase tracking-[0.16em] text-[var(--ticket-paper)]/75 sm:px-6">
          <span>Instagram {SHOP_CONFIG.instagramHandle}</span>
          <span>{SHOP_CONFIG.brandName} • {SHOP_CONFIG.location}</span>
        </div>
      </div>

      {/* Actions */}
      <div className="no-print mx-auto mt-6 grid max-w-lg grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent-primary)] px-5 py-3.5 text-base font-semibold text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent-primary-hover)]"
        >
          <Printer className="h-4 w-4" />
          Print Booking
        </button>

        <a
          href={`https://wa.me/91${booking.whatsappNumber}?text=${waText}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-5 py-3.5 text-base font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
        >
          <MessageCircle className="h-4 w-4" />
          Share on WhatsApp
        </a>
      </div>

      <button
        type="button"
        onClick={onBookAnother}
        className="no-print mx-auto mt-4 flex items-center justify-center gap-1.5 py-2 text-sm text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
      >
        <RotateCcw className="h-4 w-4" />
        Book another appointment
      </button>
    </div>
  );
}
