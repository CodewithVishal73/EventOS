import College from '../models/College.model.js';

/**
 * Resolve college affiliation based on email domain rules:
 * - Active colleges only (status: 'active')
 * - Exact match against college.emailDomains
 * - Subdomain match ONLY IF college.allowSubdomains === true and domain ends with '.' + registeredDomain
 *
 * @param {string} email Verified email address
 * @returns {Promise<College | null>} Matched college document or null
 */
export async function resolveCollegeAffiliation(email) {
  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return null;
  }

  const parts = email.trim().toLowerCase().split('@');
  if (parts.length !== 2) return null;
  const domain = parts[1];

  const activeColleges = await College.find({ status: 'active' });

  for (const college of activeColleges) {
    const domains = college.emailDomains.map((d) => d.toLowerCase());

    // 1. Exact domain match
    if (domains.includes(domain)) {
      return college;
    }

    // 2. Subdomain match if allowed
    if (college.allowSubdomains) {
      for (const registeredDomain of domains) {
        if (domain.endsWith('.' + registeredDomain)) {
          return college;
        }
      }
    }
  }

  return null;
}

