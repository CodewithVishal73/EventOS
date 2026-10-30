import 'dotenv/config';
import mongoose from 'mongoose';
import Event from '../src/models/Event.model.js';
import Registration from '../src/models/Registration.model.js';
import crypto from 'crypto';

const isApply = process.argv.includes('--apply');

async function migrate() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/eventos';
  console.log(`Connecting to MongoDB... (${isApply ? 'APPLY MODE' : 'DRY-RUN MODE'})`);
  await mongoose.connect(uri);

  const events = await Event.find({});
  console.log(`Found ${events.length} event(s) to inspect.`);

  let updatedEventsCount = 0;
  let createdRegistrationsCount = 0;

  for (const event of events) {
    let modified = false;

    // 1. Convert isPublic -> visibility if visibility not explicitly set
    if (!event.visibility || event.visibility === 'public') {
      if (event.isPublic === false) {
        console.log(`[Event ${event._id}] converting isPublic: false -> visibility: '${event.college ? 'college' : 'private'}'`);
        event.visibility = event.college ? 'college' : 'private';
        modified = true;
      }
    }

    // 2. Normalize venue to object if stored as string
    if (typeof event.venue === 'string') {
      console.log(`[Event ${event._id}] normalizing venue string "${event.venue}" to object`);
      event.venue = { name: event.venue, address: '', lat: null, lng: null, mapUrl: '' };
      modified = true;
    }

    // 3. Migrate embedded registrations to Registration collection
    if (Array.isArray(event.registrations) && event.registrations.length > 0) {
      for (const userId of event.registrations) {
        const existing = await Registration.findOne({ event: event._id, user: userId });
        if (!existing) {
          console.log(`[Event ${event._id}] Found embedded registration for User ${userId}. Will create Registration document.`);
          createdRegistrationsCount++;
          if (isApply) {
            await Registration.create({
              event: event._id,
              user: userId,
              status: 'registered',
              ticketId: crypto.randomBytes(16).toString('hex'),
            });
          }
        }
      }
    }

    if (modified) {
      updatedEventsCount++;
      if (isApply) {
        await event.save();
      }
    }
  }

  console.log('\n--- Migration Summary ---');
  console.log(`Events updated: ${updatedEventsCount}`);
  console.log(`Registrations created: ${createdRegistrationsCount}`);
  if (!isApply) {
    console.log('NOTICE: Dry run complete. No database changes were saved. Pass --apply to execute changes.');
  } else {
    console.log('SUCCESS: All changes applied to the database.');
  }

  await mongoose.disconnect();
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});

