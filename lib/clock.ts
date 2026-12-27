// The family's time zone, on a server that runs in another one. South Africa has no daylight saving.
const ZONE = "Africa/Johannesburg", OFFSET = "+02:00";
export const today = (at = new Date()) => at.toLocaleDateString("en-CA", { timeZone: ZONE });
export const moment = (day: string, time: string) => Date.parse(`${day}T${time}:00${OFFSET}`);
