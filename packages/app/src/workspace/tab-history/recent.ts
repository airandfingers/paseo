import AsyncStorage from "@react-native-async-storage/async-storage";
import { z } from "zod";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { createValidatedPersistStorage } from "@/storage/validated-persist-storage";
import { rememberRecentTab, type TabVisit } from "./history";

interface RecentTabs {
  visits: TabVisit[];
}

const recentTabsSchema: z.ZodType<RecentTabs> = z.object({
  visits: z.array(z.object({ workspaceKey: z.string(), tabId: z.string() })),
});

// The strict layout schema is shared with older clients. Only recent IDs survive a restart.
export const useRecentTabs = create<RecentTabs>()(
  persist<RecentTabs>(() => ({ visits: [] }), {
    name: "paseo:recent-workspace-tabs",
    storage: createValidatedPersistStorage(AsyncStorage, recentTabsSchema),
    merge: (saved, current) => ({
      visits: current.visits.reduceRight(
        rememberRecentTab,
        (saved as RecentTabs | undefined)?.visits ?? [],
      ),
    }),
  }),
);

export function recordRecentTab(visit: TabVisit) {
  useRecentTabs.setState(({ visits }) => ({ visits: rememberRecentTab(visits, visit) }));
}
