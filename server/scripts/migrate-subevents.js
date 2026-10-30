import 'dotenv/config';
import mongoose from 'mongoose';
import Event from '../src/models/Event.model.js';
import SubEvent from '../src/models/SubEvent.model.js';

const isApply = process.argv.includes('--apply');

async function migrate() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/eventos';
  console.log(`Connecting to MongoDB... (${isApply ? 'APPLY MODE' : 'DRY-RUN MODE'})`);
  await mongoose.connect(uri);

  const events = await Event.find({ 'schedule.0': { $exists: true } });
  console.log(`Found ${events.length} event(s) with embedded schedule items.`);

  let createdCount = 0;

  for (const event of events) {
    if (!Array.isArray(event.schedule)) continue;

    for (let i = 0; i < event.schedule.length; i++) {
      const item = event.schedule[i];

      // Check if already migrated
      const existing = await SubEvent.findOne({
        event: event._id,
        title: item.title,
        startTime: item.startTime,
      });

      if (!existing) {
        console.log(`[Event ${event._id}] Found schedule item "${item.title}". Will convert to SubEvent.`);
        createdCount++;
        if (isApply) {
          await SubEvent.create({
            event: event._id,
            title: item.title,
            description: item.description || '',
            type: ['session', 'workshop', 'competition', 'talk', 'break', 'ceremony', 'other'].includes(item.type)
              ? item.type
              : 'session',
            startTime: item.startTime,
            endTime: item.endTime,
            venueName: item.venue || '',
            version: item.version || 1,
            order: i,
            status: 'scheduled',
          });
        }
      }
    }
  }

  console.log('\n--- Migration Summary ---');
  console.log(`SubEvents created: ${createdCount}`);
  if (!isApply) {
    console.log('NOTICE: Dry run complete. No database changes were saved. Pass --apply to execute changes.');
  } else {
    console.log('SUCCESS: All SubEvent documents created.');
  }

  await mongoose.disconnect();
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});

