
import React, { useEffect, useState } from "react";
import { supabase } from "./supabase";
import "./App.css";

const ADMIN_ID = "bae2a36d-22e2-47b8-9839-f0a84ae9a576";
const BUCKET = "card-images";
const COOLDOWN_MS = 2 * 60 * 1000;

const RARITY_ORDER = {
  mythique: 5,
  legendaire: 4,
  epique: 3,
  rare: 2,
  commun: 1,
};

const RARITY_STATS = [
  { key: "commun", label: "COMMUNES" },
  { key: "rare", label: "RARES" },
  { key: "epique", label: "ÉPIQUES" },
  { key: "legendaire", label: "LÉGENDAIRES" },
  { key: "mythique", label: "MYTHIQUES" },
];

let sharedAudioContext = null;

function playGameSound(kind = "click", rarity = "commun", enabled = true) {
  if (!enabled || typeof window === "undefined") return;

  try {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return;

    if (!sharedAudioContext) {
      sharedAudioContext = new AudioContextClass();
    }

    const context = sharedAudioContext;

    if (context.state === "suspended") {
      context.resume();
    }

    const rarityTones = {
      commun: [420],
      rare: [520, 680],
      epique: [580, 760, 920],
      legendaire: [650, 850, 1050],
      mythique: [520, 740, 980, 1250],
    };

    let tones = [440];

    if (kind === "card") {
      tones = rarityTones[rarityClass(rarity)] || [420];
    } else if (kind === "pack") {
      tones = [330, 440, 550, 660];
    } else if (kind === "reveal") {
      tones = rarityTones[rarityClass(rarity)] || [520, 680];
    } else if (kind === "trade") {
      tones = [520, 660, 880];
    } else if (kind === "success") {
      tones = [660, 880, 1100];
    } else if (kind === "error") {
      tones = [260, 190];
    }

    const start = context.currentTime;

    tones.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const toneStart = start + index * 0.11;

      oscillator.type = kind === "error" ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(frequency, toneStart);

      gain.gain.setValueAtTime(0.0001, toneStart);
      gain.gain.exponentialRampToValueAtTime(0.11, toneStart + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, toneStart + 0.2);

      oscillator.connect(gain);
      gain.connect(context.destination);

      oscillator.start(toneStart);
      oscillator.stop(toneStart + 0.22);
    });
  } catch (error) {
    console.warn("Son indisponible :", error);
  }
}

function resizeImage(file) {
