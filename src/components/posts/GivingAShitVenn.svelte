<figure class="not-prose my-8">
	<svg
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 840 780"
		role="img"
		aria-labelledby="giving-a-shit-venn-title giving-a-shit-venn-desc"
		class="venn block h-auto w-full"
	>
		<title id="giving-a-shit-venn-title">Giving a shit</title>
		<desc id="giving-a-shit-venn-desc">
			A Venn diagram where seeing clearly, caring, and acting overlap. Their shared center is giving
			a shit.
		</desc>

		<rect class="paper" x="0.75" y="0.75" width="838.5" height="778.5" rx="24" />

		<circle class="circle see" cx="420" cy="276" r="238" />
		<circle class="echo see" cx="417" cy="278" r="240" />
		<circle class="circle care" cx="288" cy="504" r="238" />
		<circle class="echo care" cx="290" cy="501" r="240" />
		<circle class="circle act" cx="552" cy="504" r="238" />
		<circle class="echo act" cx="549" cy="507" r="240" />

		<g transform="rotate(-1.5 420 162)">
			<text class="name" x="420" y="152">SEE CLEARLY</text>
			<text class="note" x="420" y="177">taste · attention · reality</text>
		</g>
		<g transform="rotate(-2 196 572)">
			<text class="name" x="196" y="562">CARE</text>
			<text class="note" x="196" y="588">conviction · self-obligation</text>
		</g>
		<g transform="rotate(1.5 644 572)">
			<text class="name" x="644" y="562">ACT</text>
			<text class="note" x="644" y="588">skill · agency · leverage</text>
		</g>

		<g transform="rotate(-2 292 362)">
			<text class="lens" x="292" y="346">FRUSTRATION</text>
			<text class="lens-note" x="292" y="365">seeing + caring,</text>
			<text class="lens-note" x="292" y="381">unable to act</text>
		</g>
		<g transform="rotate(2 548 362)">
			<text class="lens" x="548" y="346">SOULLESS WORK</text>
			<text class="lens-note" x="548" y="365">seeing + acting,</text>
			<text class="lens-note" x="548" y="381">without care</text>
		</g>
		<g transform="rotate(0.8 420 603)">
			<text class="lens" x="420" y="586">WASTED EFFORT</text>
			<text class="lens-note" x="420" y="605">caring + acting,</text>
			<text class="lens-note" x="420" y="621">without seeing</text>
		</g>

		<g transform="rotate(-1 420 432)">
			<text class="center" x="420" y="420">GIVING</text>
			<text class="center" x="420" y="447">A SHIT</text>
		</g>
	</svg>
</figure>

<style>
	.venn .paper {
		fill: var(--color-mantle);
		stroke: var(--color-surface0);
		stroke-width: 1.5;
		transition:
			fill 0.5s ease-in-out,
			stroke 0.5s ease-in-out;
	}

	.venn .circle {
		fill-opacity: 0.14;
		stroke-width: 3.5;
		stroke-linecap: round;
		stroke-opacity: 0.85;
	}

	.venn .echo {
		fill: none;
		stroke-width: 1.4;
		stroke-dasharray: 6 9;
		opacity: 0.45;
	}

	.venn .see {
		stroke: var(--color-maroon);
	}

	.venn .care {
		stroke: var(--color-yellow);
	}

	.venn .act {
		stroke: var(--color-teal);
	}

	.venn .circle.see {
		fill: var(--color-maroon);
	}

	.venn .circle.care {
		fill: var(--color-yellow);
	}

	.venn .circle.act {
		fill: var(--color-teal);
	}

	.venn text {
		fill: var(--color-text);
		font-family: ui-rounded, 'SF Pro Rounded', system-ui, sans-serif;
		text-anchor: middle;
	}

	.venn .name {
		font-size: 23px;
		font-weight: 760;
		letter-spacing: 2px;
	}

	.venn .note {
		fill: var(--color-subtext1);
		font-size: 14.5px;
		font-weight: 520;
	}

	.venn .lens {
		font-size: 13.5px;
		font-weight: 700;
		letter-spacing: 0.6px;
	}

	.venn .lens-note {
		fill: var(--color-subtext1);
		font-size: 12px;
	}

	.venn .center {
		font-size: 22px;
		font-weight: 820;
		letter-spacing: 1.5px;
	}
</style>
