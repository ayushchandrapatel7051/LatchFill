import type { DetailKey, ModuleKey, Profile, Slot } from '../contracts';
import { details, links, tidyLink, validDetail } from './details';
import { modules } from './setup';

const basic = { fullName: 'Full name', phone: 'Phone', personalEmail: 'Personal email', collegeEmail: 'College email' } as const;
const isBasic = (slot: Slot): slot is keyof typeof basic => slot in basic;
const section = (slot: Slot) => slot.startsWith('section:') ? slot.slice(8) as ModuleKey : undefined;

export function slotLabel(slot: Slot) {
  const key = section(slot);
  return key ? modules[key] : isBasic(slot) ? basic[slot] : details[slot as DetailKey][1];
}

export function slotValue(profile: Profile, slot: Slot) {
  const key = section(slot);
  return (key ? profile.modules?.[key] : isBasic(slot) ? profile[slot] : profile.details?.[slot as DetailKey]) ?? '';
}

/** The profile with one saved answer changed, or nothing when the answer is not valid there. */
export function withSlot(profile: Profile, slot: Slot, typed: string): Profile | undefined {
  const value = (links as readonly string[]).includes(slot) ? tidyLink(typed) : typed.trim();
  if (!value || /[\u0000-\u001f\u007f]/.test(value)) return;
  const key = section(slot);
  if (key) return value.length <= 256 ? { ...profile, modules: { ...profile.modules, [key]: value } } : undefined;
  if (isBasic(slot)) {
    const longest = { fullName: 160, phone: 32, personalEmail: 254, collegeEmail: 254 }[slot];
    if (value.length > longest || (slot.endsWith('Email') && !validDetail('workEmail', value))) return;
    return { ...profile, [slot]: value };
  }
  return validDetail(slot as DetailKey, value) ? { ...profile, details: { ...profile.details, [slot]: value } } : undefined;
}

/** Opens `id` on this site from now on, or no profile when `id` is missing. */
export function openOn(profiles: readonly Profile[], origin: string, id?: string): Profile[] {
  return profiles.map(profile => {
    const sites = (profile.sites ?? []).filter(site => site !== origin);
    if (profile.id === id) sites.push(origin);
    if (sites.length === (profile.sites ?? []).length && sites.every((site, i) => site === profile.sites?.[i])) return profile;
    const { sites: _, ...rest } = profile;
    return sites.length ? { ...rest, sites: sites.slice(-200) } : rest;
  });
}
