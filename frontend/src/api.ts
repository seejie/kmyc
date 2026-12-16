import type { Campaign } from "./types";

export async function fetchCampaign(): Promise<Campaign> {
  const response = await fetch("/api/campaign");
  if (!response.ok) throw new Error(`史料接口返回 ${response.status}`);
  const data = (await response.json()) as Campaign;
  if (!data?.meta?.title || !data.meta.start) throw new Error("史料数据不完整");
  return data;
}
