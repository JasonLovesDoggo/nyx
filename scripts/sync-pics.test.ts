import { describe, expect, test } from 'bun:test';
import { clockFaceDate, readLangAlt } from './sync-pics';

describe('readLangAlt', () => {
	test('reads every shape exifr returns, trimmed', () => {
		expect(readLangAlt('  Alley lanterns ')).toBe('Alley lanterns');
		expect(readLangAlt({ lang: 'x-default', value: 'Alley lanterns' })).toBe('Alley lanterns');
		expect(readLangAlt({ 'x-default': 'Alley lanterns', de: 'Gassenlaternen' })).toBe(
			'Alley lanterns'
		);
	});

	test('prefers x-default over the first language', () => {
		const value = [
			{ lang: 'de', value: 'Gassenlaternen' },
			{ lang: 'x-default', value: 'Alley lanterns' }
		];
		expect(readLangAlt(value)).toBe('Alley lanterns');
		expect(readLangAlt({ de: 'Gassenlaternen', 'x-default': 'Alley lanterns' })).toBe(
			'Alley lanterns'
		);
	});

	test('falls back to another language when x-default is blank or missing', () => {
		expect(readLangAlt([{ lang: 'de', value: 'Gassenlaternen' }])).toBe('Gassenlaternen');
		expect(readLangAlt({ 'x-default': '  ', de: 'Gassenlaternen' })).toBe('Gassenlaternen');
	});

	test('empty and missing values are null', () => {
		expect(readLangAlt(undefined)).toBeNull();
		expect(readLangAlt(null)).toBeNull();
		expect(readLangAlt('   ')).toBeNull();
		expect(readLangAlt({ lang: 'x-default', value: '' })).toBeNull();
		expect(readLangAlt([])).toBeNull();
	});
});

describe('clockFaceDate', () => {
	test('keeps the date as the camera wrote it, whatever the zone', () => {
		expect(clockFaceDate('2026:10:03 23:30:00')).toBe('2026-10-03');
		expect(clockFaceDate('2026-10-03T23:30:00+09:00')).toBe('2026-10-03');
	});

	test('reads a revived Date in local time', () => {
		expect(clockFaceDate(new Date(2026, 9, 3, 23, 30))).toBe('2026-10-03');
	});

	test('empty or unset dates are null', () => {
		expect(clockFaceDate('0000:00:00 00:00:00')).toBeNull();
		expect(clockFaceDate('    :  :     :  :  ')).toBeNull();
		expect(clockFaceDate(undefined)).toBeNull();
		expect(clockFaceDate(new Date('nope'))).toBeNull();
	});
});
