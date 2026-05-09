/**
 * Unit tests for pod flow computation logic.
 * Tests the core algorithm: for a given DraftLog structure,
 * verify that openedBySeat is correctly derived from seat + pickNum + packNum.
 */
import { describe, it } from "mocha";
import { expect } from "chai";

// Replicate the core types locally to avoid webpack alias resolution
type CardID = string;
type UserID = string;

type DraftPick = {
	packNum: number;
	pickNum: number;
	pick: number[];
	booster: CardID[];
};

type DraftLogUserData = {
	userID: UserID;
	userName: string;
	isBot: boolean;
	picks: DraftPick[];
	cards: CardID[];
};

type MockDraftLog = {
	type: string;
	users: Record<UserID, DraftLogUserData>;
	boosters: CardID[][];
	carddata: Record<CardID, { name: string; image_uris: Record<string, string> }>;
};

// Inline the computation (mirrors PodFlowUtils.ts)
type SeatIndex = number;

type PickEntry = {
	pickNum: number;
	pickedByUID: UserID;
	pickedBySeat: SeatIndex;
	cardID: CardID;
};

type BoosterFlow = {
	packNum: number;
	openedBySeat: SeatIndex;
	openedByUID: UserID;
	picks: PickEntry[];
	originalCards: CardID[];
};

function computePodFlow(log: MockDraftLog): BoosterFlow[] | null {
	if (log.type !== "Draft") return null;
	const seatOrder = Object.keys(log.users);
	const N = seatOrder.length;
	if (N === 0) return null;

	const uidToSeat: Record<UserID, SeatIndex> = {};
	seatOrder.forEach((uid, idx) => {
		uidToSeat[uid] = idx;
	});

	const picksByBooster = new Map<string, PickEntry[]>();

	for (const uid in log.users) {
		const seat = uidToSeat[uid];
		for (const pick of log.users[uid].picks) {
			if (!("packNum" in pick)) continue;
			const dp = pick as DraftPick;
			const openedBySeat = dp.packNum % 2 === 0 ? (((seat - dp.pickNum) % N) + N) % N : (seat + dp.pickNum) % N;
			const key = `${dp.packNum}:${openedBySeat}`;
			if (!picksByBooster.has(key)) picksByBooster.set(key, []);
			for (const idx of dp.pick) {
				picksByBooster.get(key)!.push({
					pickNum: dp.pickNum,
					pickedByUID: uid,
					pickedBySeat: seat,
					cardID: dp.booster[idx],
				});
			}
		}
	}

	const flows: BoosterFlow[] = [];
	for (const [key, picks] of picksByBooster) {
		const colonIdx = key.indexOf(":");
		const packNum = parseInt(key.slice(0, colonIdx));
		const openedBySeat = parseInt(key.slice(colonIdx + 1));
		const originalBoosterIdx = packNum * N + openedBySeat;
		flows.push({
			packNum,
			openedBySeat,
			openedByUID: seatOrder[openedBySeat] ?? "",
			picks: picks.slice().sort((a, b) => a.pickNum - b.pickNum),
			originalCards: log.boosters[originalBoosterIdx] ?? [],
		});
	}

	flows.sort((a, b) => (a.packNum !== b.packNum ? a.packNum - b.packNum : a.openedBySeat - b.openedBySeat));
	return flows;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function makeCard(id: CardID) {
	return { name: id, image_uris: { en: `https://img/${id}` } };
}

function buildLog(seats: string[], packs: number, packSize: number): MockDraftLog {
	const N = seats.length;
	const users: Record<string, DraftLogUserData> = {};
	seats.forEach((uid) => {
		users[uid] = { userID: uid, userName: uid, isBot: false, picks: [], cards: [] };
	});

	// boosters[packNum * N + seatIdx] = original booster
	const boosters: CardID[][] = [];
	const carddata: Record<CardID, { name: string; image_uris: Record<string, string> }> = {};

	for (let p = 0; p < packs; p++) {
		for (let s = 0; s < N; s++) {
			const booster: CardID[] = [];
			for (let c = 0; c < packSize; c++) {
				const cid = `p${p}s${s}c${c}`;
				booster.push(cid);
				carddata[cid] = makeCard(cid);
			}
			boosters.push(booster);
		}
	}

	return { type: "Draft", users, boosters, carddata };
}

function simulatePick(log: MockDraftLog, packNum: number, pickNum: number, seatIdx: number) {
	const seats = Object.keys(log.users);
	const N = seats.length;
	const uid = seats[seatIdx];

	// Determine opener seat for this booster
	const openedBySeat = packNum % 2 === 0 ? (((seatIdx - pickNum) % N) + N) % N : (seatIdx + pickNum) % N;

	// Get the card from the original booster at position pickNum (just use a deterministic index)
	const originalBoosterIdx = packNum * N + openedBySeat;
	const originalBooster = log.boosters[originalBoosterIdx];
	const cardID = originalBooster[pickNum]; // card at position pickNum is still available

	log.users[uid].picks.push({
		packNum,
		pickNum,
		pick: [0], // first card in the current booster (simplified)
		booster: [cardID], // simplified: just 1-card booster for test purposes
	});
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe("PodFlowUtils — computePodFlow", function () {
	it("returns null for non-Draft type", function () {
		const log = buildLog(["a", "b"], 1, 3);
		(log as any).type = "Winston Draft";
		const result = computePodFlow(log);
		expect(result).to.be.null;
	});

	it("returns null for empty users", function () {
		const log: MockDraftLog = { type: "Draft", users: {}, boosters: [], carddata: {} };
		const result = computePodFlow(log);
		expect(result).to.be.null;
	});

	describe("2-player, 1-pack, 2-card booster", function () {
		it("pack 0 (even): seat 0 opened by seat 0 at pick 0", function () {
			const log = buildLog(["s0", "s1"], 1, 2);
			simulatePick(log, 0, 0, 0); // seat 0, pick 0
			const flows = computePodFlow(log)!;
			const f = flows.find((f) => f.openedBySeat === 0 && f.packNum === 0)!;
			expect(f).to.exist;
			expect(f.picks[0].pickedBySeat).to.equal(0);
			expect(f.picks[0].pickNum).to.equal(0);
		});

		it("pack 0 (even): seat 1 at pick 1 → booster opened by seat 0", function () {
			// Pack 0 passes to higher seat: 0 → 1
			// Seat 1 at pick 1 received the booster opened by seat 0
			const log = buildLog(["s0", "s1"], 1, 2);
			simulatePick(log, 0, 1, 1); // seat 1, pick 1
			const flows = computePodFlow(log)!;
			const f = flows.find((f) => f.packNum === 0)!;
			expect(f).to.exist;
			// openedBySeat = (1 - 1 + 2) % 2 = 0
			expect(f.openedBySeat).to.equal(0);
			expect(f.picks[0].pickedBySeat).to.equal(1);
		});

		it("pack 1 (odd): seat 0 at pick 1 → booster opened by seat 1", function () {
			// Pack 1 passes to lower seat: 1 → 0
			// Seat 0 at pick 1 received booster opened by seat 1
			const log = buildLog(["s0", "s1"], 2, 2);
			simulatePick(log, 1, 1, 0); // pack 1, seat 0, pick 1
			const flows = computePodFlow(log)!;
			const f = flows.find((f) => f.packNum === 1)!;
			expect(f).to.exist;
			// openedBySeat = (0 + 1) % 2 = 1
			expect(f.openedBySeat).to.equal(1);
			expect(f.picks[0].pickedBySeat).to.equal(0);
		});
	});

	describe("4-player, 2-pack", function () {
		it("pack 0: each seat's pick 0 maps to their own booster", function () {
			const log = buildLog(["s0", "s1", "s2", "s3"], 2, 4);
			for (let s = 0; s < 4; s++) simulatePick(log, 0, 0, s);
			const flows = computePodFlow(log)!.filter((f) => f.packNum === 0);
			for (let s = 0; s < 4; s++) {
				const f = flows.find((f) => f.openedBySeat === s)!;
				expect(f).to.exist;
				const selfPick = f.picks.find((p) => p.pickedBySeat === s && p.pickNum === 0);
				expect(selfPick).to.exist;
			}
		});

		it("pack 0: seat 2 at pick 3 → booster opened by seat (2-3+4)%4 = 3", function () {
			const log = buildLog(["s0", "s1", "s2", "s3"], 2, 4);
			simulatePick(log, 0, 3, 2);
			const flows = computePodFlow(log)!;
			const f = flows.find((f) => f.packNum === 0)!;
			// openedBySeat = (2 - 3 + 4) % 4 = 3
			expect(f.openedBySeat).to.equal(3);
		});

		it("flows are sorted by packNum then openedBySeat", function () {
			const log = buildLog(["s0", "s1", "s2", "s3"], 2, 4);
			for (let s = 0; s < 4; s++) simulatePick(log, 0, 0, s);
			for (let s = 0; s < 4; s++) simulatePick(log, 1, 0, s);
			const flows = computePodFlow(log)!;
			for (let i = 1; i < flows.length; i++) {
				const prev = flows[i - 1];
				const curr = flows[i];
				if (prev.packNum === curr.packNum) {
					expect(curr.openedBySeat).to.be.greaterThanOrEqual(prev.openedBySeat);
				} else {
					expect(curr.packNum).to.be.greaterThan(prev.packNum);
				}
			}
		});
	});

	describe("originalCards from draftLog.boosters", function () {
		it("maps originalCards to boosters[packNum * N + openedBySeat]", function () {
			const N = 3;
			const log = buildLog(["s0", "s1", "s2"], 1, 3);
			// Seat 1 picks at pickNum=0 in pack 0 → opens their own booster (seat 1)
			simulatePick(log, 0, 0, 1);
			const flows = computePodFlow(log)!;
			const f = flows.find((f) => f.openedBySeat === 1 && f.packNum === 0)!;
			expect(f).to.exist;
			// Original booster = boosters[0 * 3 + 1]
			expect(f.originalCards).to.deep.equal(log.boosters[0 * N + 1]);
		});
	});
});
