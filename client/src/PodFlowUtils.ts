import type { DraftLog, DraftPick } from "@/DraftLog";
import type { UserID } from "@/IDTypes";
import type { CardID } from "@/CardTypes";

export type SeatIndex = number;

export type PickEntry = {
	pickNum: number;
	pickedByUID: UserID;
	pickedBySeat: SeatIndex;
	cardID: CardID;
};

export type BoosterFlow = {
	packNum: number;
	openedBySeat: SeatIndex;
	openedByUID: UserID;
	picks: PickEntry[];
	originalCards: CardID[];
};

export type PodFlowResult = {
	seatOrder: UserID[];
	flows: BoosterFlow[];
	numPacks: number;
};

/**
 * Computes the full pod flow from a completed DraftLog.
 *
 * Passing direction per pack:
 *   packNum even (0, 2): next = seat+1 → openedBySeat = (seat - pickNum + N) % N
 *   packNum odd  (1):    next = seat-1 → openedBySeat = (seat + pickNum)     % N
 *
 * Original booster layout in draftLog.boosters (flat):
 *   boosters[packNum * N + openedBySeat]
 */
export function computePodFlow(log: DraftLog): PodFlowResult | null {
	if (log.type !== "Draft") return null;
	if (!log.users || !log.boosters) return null;

	const seatOrder = Object.keys(log.users);
	const N = seatOrder.length;
	if (N === 0) return null;

	const uidToSeat: Record<UserID, SeatIndex> = {};
	seatOrder.forEach((uid, idx) => {
		uidToSeat[uid] = idx;
	});

	// Accumulate picks per (packNum, openedBySeat)
	const picksByBooster = new Map<string, PickEntry[]>();

	for (const uid in log.users) {
		const seat = uidToSeat[uid];
		if (seat === undefined) continue;
		for (const pick of log.users[uid].picks) {
			if (!("packNum" in pick)) continue;
			const dp = pick as DraftPick;
			const openedBySeat = dp.packNum % 2 === 0 ? (((seat - dp.pickNum) % N) + N) % N : (seat + dp.pickNum) % N;
			const key = `${dp.packNum}:${openedBySeat}`;
			if (!picksByBooster.has(key)) picksByBooster.set(key, []);
			for (const idx of dp.pick) {
				if (idx < dp.booster.length) {
					picksByBooster.get(key)!.push({
						pickNum: dp.pickNum,
						pickedByUID: uid,
						pickedBySeat: seat,
						cardID: dp.booster[idx],
					});
				}
			}
		}
	}

	const flows: BoosterFlow[] = [];
	let maxPackNum = 0;

	for (const [key, picks] of picksByBooster) {
		const colonIdx = key.indexOf(":");
		const packNum = parseInt(key.slice(0, colonIdx));
		const openedBySeat = parseInt(key.slice(colonIdx + 1));
		const openedByUID = seatOrder[openedBySeat] ?? "";
		const originalBoosterIdx = packNum * N + openedBySeat;
		const originalCards: CardID[] = log.boosters[originalBoosterIdx] ?? [];

		if (packNum > maxPackNum) maxPackNum = packNum;

		flows.push({
			packNum,
			openedBySeat,
			openedByUID,
			picks: picks.slice().sort((a, b) => a.pickNum - b.pickNum),
			originalCards,
		});
	}

	flows.sort((a, b) => (a.packNum !== b.packNum ? a.packNum - b.packNum : a.openedBySeat - b.openedBySeat));

	return { seatOrder, flows, numPacks: maxPackNum + 1 };
}

/** Returns the CardIDs from a booster that were never picked (discarded or undrafted). */
export function getUndraftedCards(flow: BoosterFlow): CardID[] {
	const picked = new Set<CardID>();
	for (const p of flow.picks) picked.add(p.cardID);
	return flow.originalCards.filter((cid) => !picked.has(cid));
}
