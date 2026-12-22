import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { Activity, User, Mission, ActivityGroup } from '../models';
import { ADMIN_EMAIL, ADMIN_PASSWORD } from '../config';
import { israelDayString } from '../utils/israelTime';

export async function migrateActivities(): Promise<void> {
  const oldActivities = await Activity.find({
    loginComponent: { $exists: true, $ne: null },
  });

  if (oldActivities.length === 0) return;

  let count = 0;
  for (const activity of oldActivities) {
    const wasType = activity.loginComponent;

    if (activity.loginComponent === 'academy') {
      activity.loginFields = ['email'];
      activity.emailGoogle = true;
    } else {
      activity.loginFields = ['name'];
    }

    if (!activity.connectionType) {
      activity.connectionType = 'single';
    }
    activity.loginComponent = undefined;
    await activity.save();
    count++;
    console.log(`  Migrated activity: ${activity.code} (was ${wasType})`);
  }

  console.log(`✅ Migrated ${count} activit${count === 1 ? 'y' : 'ies'}`);
}

export async function migrateActivityGroups(): Promise<void> {
  const missing = await ActivityGroup.find({ activityDay: { $exists: false } }).select('createdAt');
  if (missing.length > 0) {
    const bulk = missing.map((g) => ({
      updateOne: {
        filter: { _id: g._id },
        update: { $set: { activityDay: israelDayString(g.createdAt ?? new Date()) } },
      },
    }));
    await ActivityGroup.bulkWrite(bulk);
    console.log(`✅ Backfilled activityDay on ${missing.length} group(s)`);
  }

  try {
    const indexes = await ActivityGroup.collection.indexes();
    const legacy = indexes.find((i) => i.name === 'activityId_1_nameNormalized_1');
    if (legacy) {
      await ActivityGroup.collection.dropIndex('activityId_1_nameNormalized_1');
      console.log('✅ Dropped legacy group name index (activityId_1_nameNormalized_1)');
    }
  } catch (err) {
    console.warn('⚠️  Could not drop legacy group index:', (err as Error).message);
  }

  await ActivityGroup.syncIndexes();
}

export async function seedBuiltInMission(): Promise<void> {
  const count = await Mission.countDocuments();
  if (count > 0) return;

  await Mission.create({
    name: 'פעילות מיחזור גני יהושוע',
    description: 'משימת מיחזור אינטראקטיבית בפארק גני יהושוע',
    customer: 'גני יהושוע',
    explanationScreens: [
      {
        header: 'ברוכים הבאים!',
        description: 'ברוכים הבאים למשימת המיחזור בפארק גני יהושוע!',
        buttonText: 'התחילו',
        backgroundImage: '/images/mission-bg-1.svg',
      },
      {
        header: 'על המשימה',
        description: 'במשימה זו תלמדו על חשיבות המיחזור ותעזרו לנו לשמור על הסביבה.',
        buttonText: 'המשך',
        backgroundImage: '/images/mission-bg-1.svg',
      },
      {
        header: 'איך זה עובד?',
        description: 'תעברו מסכי הסבר, תפתרו פאזל ותמיינו פסולת לפחים הנכונים.',
        buttonText: 'יוצאים למשימה!',
        backgroundImage: '/images/mission-bg-1.svg',
      },
    ],
  });
  console.log('✅ Seeded built-in recycling mission');
}

export async function seedSuperAdmin(): Promise<void> {
  const count = await User.countDocuments();
  if (count > 0) return;

  const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 10);
  await User.create({
    email: ADMIN_EMAIL.toLowerCase().trim(),
    password: hashedPassword,
    role: 'super_admin',
  });
  console.log(`✅ Seeded super_admin user: ${ADMIN_EMAIL}`);
}

export type EmployeeLinkPlan = { action: 'skip' | 'create' | 'link'; elevatedFrom?: string };

export function employeeLinkPlan(existingRole: string | undefined, active: boolean): EmployeeLinkPlan {
  if (!active) return { action: 'skip' };
  if (!existingRole) return { action: 'create' };
  return existingRole === 'super_admin' ? { action: 'link' } : { action: 'link', elevatedFrom: existingRole };
}

export async function migrateManageLoginsToUsers(): Promise<void> {
  const { ManageUser } = await import('../models/manage/ManageUser');
  const legacy = await ManageUser.collection
    .find({ passwordHash: { $exists: true } })
    .project<{ _id: Types.ObjectId; email: string; name: string; passwordHash: string; active: boolean }>({ email: 1, name: 1, passwordHash: 1, active: 1 })
    .toArray();

  for (const m of legacy) {
    const existing = await User.findOne({ email: m.email });
    const plan = employeeLinkPlan(existing?.role, m.active !== false);
    if (plan.action === 'skip') {
      console.log(`⏭️  Inactive Manage user not given a login: ${m.email}`);
    } else if (plan.action === 'create') {
      await User.create({ email: m.email, name: m.name, password: m.passwordHash, role: 'super_admin', manageUserId: m._id });
      console.log(`✅ Employee login created from Manage: ${m.email}`);
    } else {
      await User.updateOne({ _id: existing!._id }, { $set: { role: 'super_admin', manageUserId: m._id, updatedAt: new Date() } });
      console.log(`✅ Employee linked to existing user: ${m.email}${plan.elevatedFrom ? ` (role ${plan.elevatedFrom} → super_admin)` : ''}`);
    }
    await ManageUser.collection.updateOne({ _id: m._id }, { $unset: { passwordHash: '', mustChangePassword: '' } });
  }
}

export async function relaxLearningReportIndex(): Promise<void> {
  const mongoose = (await import('mongoose')).default;
  const collection = mongoose.connection.db?.collection('learning_processes');
  if (!collection) return;
  try {
    const indexes = await collection.indexes();
    const legacy = indexes.find((i) => i.name === 'reportId_1' && !i.partialFilterExpression);
    if (!legacy) return;
    await collection.dropIndex('reportId_1');
    const { LearningProcess } = await import('../models');
    await LearningProcess.createIndexes();
    console.log('✅ Replaced learning_processes.reportId_1 with a partial unique index');
  } catch (err) {
    console.warn('⚠️  Could not replace the learning report index:', (err as Error).message);
  }
}

export async function clearPhoneEmails(): Promise<void> {
  const mongoose = (await import('mongoose')).default;
  const db = mongoose.connection.db;
  if (!db) return;
  try {
    const result = await db.collection('employees').updateMany({ email: { $type: 'string', $not: /@/ } }, { $unset: { email: '' } });
    if (result.modifiedCount > 0) console.log(`✅ Cleared ${result.modifiedCount} worker emails that held a phone number`);
  } catch (err) {
    console.warn('⚠️  Could not clear the phone numbers saved as worker emails:', (err as Error).message);
  }
}

export async function addContentAudience(): Promise<void> {
  const mongoose = (await import('mongoose')).default;
  const db = mongoose.connection.db;
  if (!db) return;
  try {
    for (const name of ['weekly_activities', 'knowledge_documents']) {
      const result = await db.collection(name).updateMany({ audience: { $exists: false } }, { $set: { audience: '' } });
      if (result.modifiedCount > 0) console.log(`✅ Gave ${result.modifiedCount} ${name} the whole-company audience`);
    }
    const weekly = db.collection('weekly_activities');
    const indexes = await weekly.indexes();
    if (indexes.some((i) => i.name === 'organizationId_1_slot_1')) {
      await weekly.dropIndex('organizationId_1_slot_1');
      const { WeeklyActivity } = await import('../models');
      await WeeklyActivity.createIndexes();
      console.log('✅ Weekly activities are now unique per company, audience and week');
    }
  } catch (err) {
    console.warn('⚠️  Could not add the content audience:', (err as Error).message);
  }
}

const MIX_WEEKLY_RETESTS = 'mix-weekly-retests';

export async function mixWeeklyRetests(): Promise<void> {
  const mongoose = (await import('mongoose')).default;
  const db = mongoose.connection.db;
  if (!db) return;
  try {
    const migrations = db.collection<{ _id: string; at: Date }>('migrations');
    if (await migrations.findOne({ _id: MIX_WEEKLY_RETESTS })) return;
    const ids = await db.collection('weekly_activities').distinct('activityId', { activityId: { $ne: null } });
    const result = ids.length > 0 ? await db.collection('activities').updateMany({ _id: { $in: ids }, 'learning.retestFormat': 'trivia' }, { $set: { 'learning.retestFormat': 'mixed' } }) : null;
    await migrations.updateOne({ _id: MIX_WEEKLY_RETESTS }, { $setOnInsert: { at: new Date() } }, { upsert: true });
    if (result && result.modifiedCount > 0) console.log(`✅ ${result.modifiedCount} weekly tests now retest with every station kind`);
  } catch (err) {
    console.warn('⚠️  Could not switch the weekly retests to every station kind:', (err as Error).message);
  }
}

const SITE_CONTACTS = 'site-contacts';

export async function moveContactToSites(): Promise<void> {
  const mongoose = (await import('mongoose')).default;
  const db = mongoose.connection.db;
  if (!db) return;
  try {
    const migrations = db.collection<{ _id: string; at: Date }>('migrations');
    if (await migrations.findOne({ _id: SITE_CONTACTS })) return;
    const organizations = db.collection('organizations');
    const owners = await organizations.find({ contactEmail: { $type: 'string', $ne: '' }, 'sites.0': { $exists: true } }, { projection: { contactEmail: 1 } }).toArray();
    let moved = 0;
    for (const owner of owners) {
      const result = await organizations.updateOne({ _id: owner._id }, { $set: { 'sites.$[site].contacts': [{ name: '', email: owner.contactEmail }] } }, { arrayFilters: [{ 'site.contacts.0': { $exists: false } }] });
      moved += result.modifiedCount;
    }
    await migrations.updateOne({ _id: SITE_CONTACTS }, { $setOnInsert: { at: new Date() } }, { upsert: true });
    if (moved > 0) console.log(`✅ ${moved} companies now send their reports to a contact per site`);
  } catch (err) {
    console.warn('⚠️  Could not move the company contact to the sites:', (err as Error).message);
  }
}

export async function dropManageProjectCodeIndex(): Promise<void> {
  const mongoose = (await import('mongoose')).default;
  const collection = mongoose.connection.db?.collection('mng_projects');
  if (!collection) return;
  try {
    const indexes = await collection.indexes();
    if (!indexes.some((i) => i.name === 'code_1')) return;
    await collection.dropIndex('code_1');
    console.log('✅ Dropped legacy mng_projects.code_1 index');
  } catch {
  }
  await collection.updateMany({ code: { $exists: true } }, { $unset: { code: '' } }).catch(() => {});
}

export async function seedInternalProject(): Promise<void> {
  const { Project, INTERNAL_PROJECT_NAME } = await import('../models/manage/Project');
  const { ManageUser } = await import('../models/manage/ManageUser');

  if (await Project.findOne({ type: 'internal', name: INTERNAL_PROJECT_NAME })) return;
  const owner = await ManageUser.findOne({ role: 'owner' }).select('_id');
  if (!owner) return;

  await Project.create({
    name: INTERNAL_PROJECT_NAME,
    type: 'internal',
    status: 'active',
    pmUserId: owner._id,
    createdBy: owner._id,
  });
  console.log(`✅ Seeded shared internal project: ${INTERNAL_PROJECT_NAME}`);
}
