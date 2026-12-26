import { IconBrandGithub, IconBrandLinkedin, IconBrandX } from '@tabler/icons-svelte';
import Site from '#lib/config/common.js';
import flintLogo from '/static/logos/flint.svg?inline';
import stanLogo from '/static/logos/stan.svg?inline';
import storageboxLogo from '/static/logos/storagebox.svg?inline';
import hackcanadaLogo from '/static/logos/hackcanada.svg?thumb=112';

export const Home = {
	socialLinks: [
		{
			href: Site.out.github,
			text: 'GitHub',
			icon: IconBrandGithub
		},
		{
			href: Site.out.linkedin,
			text: 'LinkedIn',
			icon: IconBrandLinkedin
		},
		{ href: Site.out.x, text: '', icon: IconBrandX }
	]
};

export interface ExperienceTimelineItem {
	company: string;
	role: string;
	url: string;
	logoUrl: string;
	logoAlt: string;
	startDate: string;
	endDate?: string; // optional endDate. If present, it's a past role.
	status?: 'current' | 'past'; // Allows marking a past role without an exact end date.
	details?: string; // Optional details for expansion
	logoScale?: number; // Optional logo scale multiplier
	logoMonochrome?: boolean;
}

export const experienceTimeline: ExperienceTimelineItem[] = [
	{
		company: 'Flint',
		role: 'Founding Engineer',
		url: 'https://www.flint.com/',
		logoUrl: flintLogo,
		logoAlt: 'Flint Logo',
		startDate: '2026-10-01',
		status: 'current',
		details:
			'Building autonomous website technology that helps companies turn more of their ad traffic into customers.',
		logoMonochrome: true
	},
	{
		company: 'Stan',
		role: 'Sr Full Stack Engineer',
		url: 'https://stan.store',
		logoUrl: stanLogo,
		logoAlt: 'Stan Logo',
		startDate: '2025-06-01',
		endDate: '2026-09-01',
		status: 'past',
		details:
			'Senior Full Stack Engineer at Stan, building AI products that help millions articulate their ideas and share them at scale.',
		logoScale: 1.15
	},
	{
		company: 'StorageBox',
		role: 'CTO',
		url: 'https://storagebox.app/',
		logoUrl: storageboxLogo,
		logoAlt: 'StorageBox Logo',
		startDate: '2024-09-01',
		endDate: '2025-06-01',
		details:
			'As CTO, I led the development of StorageBox, an innovative startup revolutionizing eco-friendly Shopify fulfillment with edge based sustainable warehousing technology and seamless logistics integrations.'
	},
	{
		company: 'Hack Canada',
		role: 'Cofounder',
		url: 'https://hackcanada.org/',
		logoUrl: hackcanadaLogo,
		logoAlt: 'Hack Canada Logo',
		startDate: '2024-09-01',
		endDate: '2025-05-01',
		details:
			"Co-launched Hack Canada, Hackathons Canada's premier national hackathon series. Organized the inaugural event (February 21–23, 2025), secured partnerships with Google, WarpDev, and Microsoft and more, oversaw all development, workshops, and mentorship sessions for 400+ participants."
	}
];
