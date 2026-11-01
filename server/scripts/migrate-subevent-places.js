/**
 * server/scripts/migrate-subevent-places.js
 * Migration script linking existing SubEvents to Place records matching venueName.
 * Dry-run by default; pass --apply to persist changes.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import SubEvent from '../src/models/SubEvent.model.js';
import Place from '../src/models/Place.model.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const isApply = process.argv.includes('--apply');

export async function migrateSubeventPlaces(options = { apply: isApply, quiet: false }) {
  const apply = Boolean(options.apply);
  const log = options.quiet ? () => {} : console.log;

  log(`\n=== SubEvent Places Migration (${apply ? 'LIVE EXECUTION (--apply)' : 'DRY-RUN'}) ===`);

  const subEvents = await SubEvent.find({}).lean();
  let examined = subEvents.length;
  let matchedCount = 0;
  let alreadySetCount = 0;
  let unmatchedCount = 0;

  for (const sub of subEvents) {
    if (sub.place) {
      alreadySetCount++;
      continue;
    }

    if (!sub.venueName || !sub.venueName.trim()) {
      unmatchedCount++;
      continue;
    }

    const trimmedVenue = sub.venueName.trim();
    const place = await Place.findOne({
      event: sub.event,
      name: { $regex: new RegExp(`^${trimmedVenue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    });

    if (place) {
      matchedCount++;
      log(`[MATCH] SubEvent '${sub.title}' (venue: '${trimmedVenue}') -> Place '${place.name}' (${place._id})`);
      if (apply) {
        await SubEvent.updateOne({ _id: sub._id }, { $set: { place: place._id } });
      }
    } else {
      unmatchedCount++;
    }
  }

  log(`\nResults:`);
  log(`- Total SubEvents examined: ${examined}`);
  log(`- Already linked to Place: ${alreadySetCount}`);
  log(`- Matched by venueName: ${matchedCount}`);
  log(`- Unmatched: ${unmatchedCount}`);
  log(`- Status: ${apply ? 'UPDATED IN DATABASE' : 'DRY-RUN (No database writes made)'}\n`);

  return {
    examined,
    alreadySet: alreadySetCount,
    matched: matchedCount,
    unmatched: unmatchedCount,
    applied: apply,
  };
}

if (process.argv[1] && process.argv[1].endsWith('migrate-subevent-places.js')) {
  const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/eventos';
  mongoose
    .connect(MONGODB_URI)
    .then(async () => {
      await migrateSubeventPlaces({ apply: isApply });
      await mongoose.disconnect();
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

