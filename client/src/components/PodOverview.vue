<template>
	<div class="pod-overview player-colors" :style="playerNameVars">
		<!-- Pack selector -->
		<div class="pod-pack-tabs">
			<button
				v-for="packIdx in podFlow.numPacks"
				:key="packIdx"
				:class="{ active: selectedPack === packIdx - 1 }"
				@click="selectedPack = packIdx - 1"
			>
				Pack {{ packIdx }}
			</button>
		</div>

		<div class="pod-legend">
			<span v-for="(uid, seat) in podFlow.seatOrder" :key="uid" class="legend-seat" :class="`player-${seat}`">
				{{ userName(uid) }}
			</span>
		</div>

		<!-- Booster rows for selected pack -->
		<div class="pod-grid">
			<div v-for="flow in currentPackFlows" :key="`${flow.packNum}:${flow.openedBySeat}`" class="booster-row">
				<!-- Opener label -->
				<div class="opener-label" :class="`player-${flow.openedBySeat}`">
					<span class="opener-name">{{ userName(flow.openedByUID) }}</span>
				</div>

				<!-- Cards in pick order -->
				<div
					v-for="pick in flow.picks"
					:key="`${pick.pickNum}-${pick.cardID}-${pick.pickedBySeat}`"
					class="card-slot picked"
					:class="`border-player-${pick.pickedBySeat}`"
					@click="openDetail(flow, pick)"
					:title="cardTitle(pick)"
				>
					<img
						v-if="cardImageURI(pick.cardID)"
						:src="cardImageURI(pick.cardID)"
						class="card-mini-img"
						:alt="cardName(pick.cardID)"
					/>
					<div v-else class="card-mini-text">{{ cardName(pick.cardID) }}</div>
					<div class="pick-badge" :class="`player-${pick.pickedBySeat}`">{{ pick.pickNum + 1 }}</div>
				</div>

				<!-- Undrafted cards -->
				<div
					v-for="(cardID, idx) in undraftedCards(flow)"
					:key="`undrafted-${idx}-${cardID}`"
					class="card-slot undrafted"
					:title="`${cardName(cardID)} — not drafted`"
				>
					<img
						v-if="cardImageURI(cardID)"
						:src="cardImageURI(cardID)"
						class="card-mini-img"
						:alt="cardName(cardID)"
					/>
					<div v-else class="card-mini-text">{{ cardName(cardID) }}</div>
				</div>
			</div>
		</div>

		<!-- Detail panel: booster journey -->
		<transition name="slide-fade">
			<div v-if="detailFlow" class="booster-detail-panel">
				<div class="detail-header">
					<span>
						Pack {{ detailFlow.packNum + 1 }} — Opened by
						<strong :class="`color-player-${detailFlow.openedBySeat}`">
							{{ userName(detailFlow.openedByUID) }}
						</strong>
					</span>
					<button class="close-btn" @click="detailFlow = null">✕</button>
				</div>

				<table class="detail-table">
					<thead>
						<tr>
							<th>Pick #</th>
							<th>Card</th>
							<th>Picked by</th>
						</tr>
					</thead>
					<tbody>
						<tr
							v-for="pick in detailFlow.picks"
							:key="`detail-${pick.pickNum}-${pick.cardID}`"
							:class="{ highlighted: detailPick && detailPick.cardID === pick.cardID }"
						>
							<td class="pick-num-cell">{{ pick.pickNum + 1 }}</td>
							<td class="card-name-cell">{{ cardName(pick.cardID) }}</td>
							<td class="player-name-cell" :class="`color-player-${pick.pickedBySeat}`">
								{{ userName(pick.pickedByUID) }}
							</td>
						</tr>
					</tbody>
				</table>

				<div v-if="undraftedCards(detailFlow).length > 0" class="undrafted-list">
					<strong>Not drafted:</strong>
					<span v-for="cid in undraftedCards(detailFlow)" :key="cid" class="undrafted-name">
						{{ cardName(cid) }}
					</span>
				</div>
			</div>
		</transition>
	</div>
</template>

<script lang="ts">
import { defineComponent, PropType } from "vue";
import type { DraftLog, DraftLogUsersData } from "@/DraftLog";
import type { CardID } from "@/CardTypes";
import type { UserID } from "@/IDTypes";
import type { Language } from "@/Types";
import {
	computePodFlow,
	getUndraftedCards,
	type BoosterFlow,
	type PickEntry,
	type PodFlowResult,
} from "../PodFlowUtils";

export default defineComponent({
	name: "PodOverview",
	props: {
		draftlog: { type: Object as PropType<DraftLog>, required: true },
		language: { type: String as PropType<Language>, required: true },
	},
	data() {
		return {
			selectedPack: 0,
			detailFlow: null as BoosterFlow | null,
			detailPick: null as PickEntry | null,
		};
	},
	computed: {
		podFlow(): PodFlowResult {
			return computePodFlow(this.draftlog) ?? { seatOrder: [], flows: [], numPacks: 0 };
		},
		currentPackFlows(): BoosterFlow[] {
			return this.podFlow.flows.filter((f) => f.packNum === this.selectedPack);
		},
		playerNameVars(): Record<string, string> {
			const vars: Record<string, string> = {};
			this.podFlow.seatOrder.forEach((uid, idx) => {
				vars[`--user-name-${idx}`] = `"${this.userName(uid)}"`;
			});
			return vars;
		},
	},
	methods: {
		userName(uid: UserID): string {
			return this.draftlog.users[uid]?.userName ?? uid;
		},
		cardName(cardID: CardID): string {
			return this.draftlog.carddata[cardID]?.name ?? cardID;
		},
		cardImageURI(cardID: CardID): string | undefined {
			const card = this.draftlog.carddata[cardID];
			if (!card?.image_uris) return undefined;
			return card.image_uris[this.language] ?? card.image_uris["en"];
		},
		cardTitle(pick: PickEntry): string {
			return `${this.cardName(pick.cardID)} → ${this.userName(pick.pickedByUID)} (pick ${pick.pickNum + 1})`;
		},
		undraftedCards(flow: BoosterFlow): CardID[] {
			return getUndraftedCards(flow);
		},
		openDetail(flow: BoosterFlow, pick: PickEntry) {
			this.detailFlow = flow;
			this.detailPick = pick;
		},
	},
});
</script>

<style scoped>
.pod-overview {
	padding: 0.5em 1em;
}

.pod-pack-tabs {
	display: flex;
	gap: 0.5em;
	margin-bottom: 0.75em;
}

.pod-pack-tabs button {
	padding: 0.3em 1em;
	border-radius: 4px;
	cursor: pointer;
	border: 1px solid #555;
	background: #2a2a2a;
	color: #ccc;
}

.pod-pack-tabs button.active {
	background: #444;
	color: #fff;
	border-color: #888;
}

.pod-legend {
	display: flex;
	flex-wrap: wrap;
	gap: 0.4em;
	margin-bottom: 0.75em;
}

.legend-seat {
	padding: 0.2em 0.6em;
	border-radius: 3px;
	font-size: 0.8em;
	color: #fff;
	opacity: 0.9;
}

.pod-grid {
	display: flex;
	flex-direction: column;
	gap: 4px;
}

.booster-row {
	display: flex;
	align-items: center;
	gap: 3px;
	min-height: 52px;
}

.opener-label {
	width: 90px;
	min-width: 90px;
	padding: 0.25em 0.4em;
	border-radius: 3px;
	font-size: 0.75em;
	color: #fff;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	align-self: stretch;
	display: flex;
	align-items: center;
}

.opener-name {
	overflow: hidden;
	text-overflow: ellipsis;
}

.card-slot {
	position: relative;
	width: 40px;
	height: 56px;
	flex-shrink: 0;
	cursor: pointer;
	border-radius: 3px;
	overflow: hidden;
	border: 2px solid transparent;
	transition: transform 0.1s;
}

.card-slot:hover {
	transform: scale(1.08);
	z-index: 10;
}

.card-slot.undrafted {
	opacity: 0.35;
	cursor: default;
	filter: grayscale(0.7);
}

.card-slot.undrafted:hover {
	transform: none;
}

.card-mini-img {
	width: 100%;
	height: 100%;
	object-fit: cover;
	display: block;
}

.card-mini-text {
	width: 100%;
	height: 100%;
	font-size: 0.55em;
	padding: 2px;
	overflow: hidden;
	background: #333;
	color: #ddd;
	word-break: break-word;
	line-height: 1.2;
}

.pick-badge {
	position: absolute;
	bottom: 1px;
	right: 1px;
	font-size: 0.65em;
	font-weight: bold;
	padding: 0 3px;
	border-radius: 2px;
	color: #fff;
	line-height: 1.4;
	pointer-events: none;
}

/* Border colors by picker seat */
.border-player-0 {
	border-color: var(--color-player-0);
}
.border-player-1 {
	border-color: var(--color-player-1);
}
.border-player-2 {
	border-color: var(--color-player-2);
}
.border-player-3 {
	border-color: var(--color-player-3);
}
.border-player-4 {
	border-color: var(--color-player-4);
}
.border-player-5 {
	border-color: var(--color-player-5);
}
.border-player-6 {
	border-color: var(--color-player-6);
}
.border-player-7 {
	border-color: var(--color-player-7);
}

/* Text color helpers */
.color-player-0 {
	color: var(--color-player-0);
}
.color-player-1 {
	color: var(--color-player-1);
}
.color-player-2 {
	color: var(--color-player-2);
}
.color-player-3 {
	color: var(--color-player-3);
}
.color-player-4 {
	color: var(--color-player-4);
}
.color-player-5 {
	color: var(--color-player-5);
}
.color-player-6 {
	color: var(--color-player-6);
}
.color-player-7 {
	color: var(--color-player-7);
}

/* Detail panel */
.booster-detail-panel {
	margin-top: 1em;
	padding: 0.75em 1em;
	background: #1e1e1e;
	border: 1px solid #444;
	border-radius: 6px;
	max-width: 600px;
}

.detail-header {
	display: flex;
	justify-content: space-between;
	align-items: center;
	margin-bottom: 0.5em;
	font-size: 0.95em;
}

.close-btn {
	background: none;
	border: none;
	color: #aaa;
	cursor: pointer;
	font-size: 1em;
	padding: 0 0.3em;
}

.close-btn:hover {
	color: #fff;
}

.detail-table {
	width: 100%;
	border-collapse: collapse;
	font-size: 0.85em;
}

.detail-table th,
.detail-table td {
	padding: 0.3em 0.5em;
	border-bottom: 1px solid #333;
	text-align: left;
}

.detail-table th {
	color: #888;
	font-weight: normal;
}

.detail-table tr.highlighted {
	background: rgba(255, 255, 255, 0.07);
}

.pick-num-cell {
	width: 3em;
	text-align: center;
}

.card-name-cell {
	max-width: 200px;
}

.player-name-cell {
	font-weight: 500;
}

.undrafted-list {
	margin-top: 0.5em;
	font-size: 0.82em;
	color: #888;
}

.undrafted-name {
	margin-left: 0.4em;
}

.undrafted-name::after {
	content: ",";
}

.undrafted-name:last-child::after {
	content: "";
}

.slide-fade-enter-active,
.slide-fade-leave-active {
	transition: all 0.2s ease;
}

.slide-fade-enter-from,
.slide-fade-leave-to {
	opacity: 0;
	transform: translateY(-8px);
}
</style>
