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

  // 3. Institutional domain recognition & auto-registration
  const isEduDomain =
    domain.endsWith('.edu') ||
    domain.endsWith('.edu.in') ||
    domain.endsWith('.ac.in') ||
    domain.endsWith('.ernet.in');

  if (isEduDomain) {
    const slug = domain.replace(/[^a-z0-9]/gi, '-').toLowerCase();
    let college = await College.findOne({
      $or: [{ emailDomains: domain }, { slug }],
    });

    if (!college) {
      const baseName = domain.split('.')[0].toUpperCase();
      const derivedName =
        baseName === 'JKLU' ? 'JK Lakshmipat University (JKLU)' : `${baseName} University`;
      try {
        college = await College.create({
          name: derivedName,
          slug,
          emailDomains: [domain],
          allowSubdomains: true,
          status: 'active',
          isVerified: true,
        });
      } catch {
        college = await College.findOne({ slug });
      }
    } else if (college && college.status !== 'active') {
      college.status = 'active';
      college.isVerified = true;
      await college.save();
    }
    return college || null;
  }

  return null;
}

