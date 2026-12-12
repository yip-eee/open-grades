import { describe, expect, it } from 'vitest';
import { DIRECTORY, customDistrict, findByBaseUrl, isAeriesHosted, normalizePortalUrl, searchDistricts, toDistrict } from './index';

describe('normalizePortalUrl', () => {
  it('accepts a bare subdomain', () => {
    expect(normalizePortalUrl('fullertonjuhsd')).toBe('https://fullertonjuhsd.aeries.net/student');
  });
  it('accepts a host without a path', () => {
    expect(normalizePortalUrl('fullertonjuhsd.aeries.net')).toBe('https://fullertonjuhsd.aeries.net/student');
  });
  it('strips the page and query from a copied link', () => {
    expect(normalizePortalUrl('https://tustinusd.aeries.net/student/LoginParent.aspx?page=Dashboard.aspx')).toBe(
      'https://tustinusd.aeries.net/student',
    );
    expect(normalizePortalUrl('https://x.asp.aeries.net/Student/GradebookDetails.aspx')).toBe('https://x.asp.aeries.net/Student');
    expect(normalizePortalUrl('https://x.aeries.net/student/Widgets/ClassSummary/GetClassSummary?IsProfile=True')).toBe(
      'https://x.aeries.net/student',
    );
  });
  it('keeps custom paths on self-hosted portals', () => {
    expect(normalizePortalUrl('https://portal.mydistrict.org/parent/Default.aspx')).toBe('https://portal.mydistrict.org/parent');
    expect(normalizePortalUrl('https://kerncoe.asp.aeries.net/cc/student/')).toBe('https://kerncoe.asp.aeries.net/cc/student');
  });
  it('upgrades http and refuses unsafe input', () => {
    expect(normalizePortalUrl('http://x.aeries.net/student')).toBe('https://x.aeries.net/student');
    expect(normalizePortalUrl('javascript:alert(1)')).toBeNull();
    expect(normalizePortalUrl('https://user:pw@x.aeries.net/student')).toBeNull();
    expect(normalizePortalUrl('https://x.aeries.net:8443/student')).toBeNull();
    expect(normalizePortalUrl('ftp://x.aeries.net')).toBeNull();
    expect(normalizePortalUrl('  ')).toBeNull();
    expect(normalizePortalUrl('not a url at all')).toBeNull();
  });
});

describe('directory data', () => {
  it('has unique ids and https base URLs without a trailing slash', () => {
    const ids = new Set<string>();
    for (const e of DIRECTORY) {
      expect(ids.has(e.id), e.id).toBe(false);
      ids.add(e.id);
      expect(e.baseUrl).toMatch(/^https:\/\/[a-z0-9.-]+(\/[A-Za-z0-9._-]+)*$/);
      expect(normalizePortalUrl(e.baseUrl)).toBe(e.baseUrl);
    }
    expect(DIRECTORY.length).toBeGreaterThan(200);
  });
  it('includes Fullerton', () => {
    expect(DIRECTORY.find((e) => e.baseUrl === 'https://fullertonjuhsd.aeries.net/student')).toBeTruthy();
  });
});

describe('searchDistricts', () => {
  it('finds by name, abbreviation, subdomain and city', () => {
    expect(searchDistricts('fullerton')[0]?.baseUrl).toContain('fullertonjuhsd');
    expect(searchDistricts('FJUHSD')[0]?.baseUrl).toContain('fullertonjuhsd');
    expect(searchDistricts('fullertonjuhsd')[0]?.baseUrl).toContain('fullertonjuhsd');
    expect(searchDistricts('tustin unified')[0]?.baseUrl).toContain('tustinusd');
    expect(searchDistricts('tustin usd')[0]?.baseUrl).toContain('tustinusd');
  });
  it('returns nothing for empty input and limits results', () => {
    expect(searchDistricts('')).toEqual([]);
    expect(searchDistricts('unified', 5).length).toBeLessThanOrEqual(5);
  });
});

describe('helpers', () => {
  it('builds District values', () => {
    const e = DIRECTORY[0];
    expect(toDistrict(e)).toEqual({ id: e.id, name: e.name, portal: 'aeries', baseUrl: e.baseUrl });
    expect(customDistrict('https://portal.x.org/parent').id).toBe('custom:portal.x.org/parent');
    expect(isAeriesHosted('https://a.aeries.net/student')).toBe(true);
    expect(isAeriesHosted('https://aeries.net.evil.com/student')).toBe(false);
  });
  it('matches a pasted link to its directory entry', () => {
    expect(findByBaseUrl('https://fullertonjuhsd.aeries.net/student/LoginParent.aspx')?.baseUrl).toBe(
      'https://fullertonjuhsd.aeries.net/student',
    );
  });
});
