import mongoose from 'mongoose';
import { config } from '../config/env.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { Systems } from '../models/System.js';
import { Incident } from '../models/Incident.js';
import { Solution } from '../models/Solution.js';

async function seed() {
    try {
        console.log('🌱 Starting database seed...');

        await mongoose.connect(config.database.uri);
        console.log('✅ Connected to MongoDB');

        // ===== Organization =====
        let org = await Organization.findOne({ slug: 'demo-org' });
        if (!org) {
            org = await Organization.create({
                name: 'Demo Organization',
                slug: 'demo-org',
                isActive: true,
            });
            console.log('✅ Created organization:', org.name);
        } else {
            console.log('ℹ️  Organization already exists:', org.name);
        }

        // ===== System Owner =====
        let systemOwner = await User.findOne({ email: 'owner@example.com' });
        if (!systemOwner) {
            systemOwner = await User.create({
                email: 'owner@example.com',
                passwordHash: 'password123',
                role: 'system_owner',
                orgId: org._id,
                firstName: 'System',
                lastName: 'Owner',
                isActive: true,
                createdBy: null,
            });
            console.log('✅ Created system owner:', systemOwner.email);
        } else {
            console.log('ℹ️  System owner already exists:', systemOwner.email);
        }

        // ===== Teamleader =====
        let teamleader = await User.findOne({ email: 'teamleader@example.com' });
        if (!teamleader) {
            teamleader = await User.create({
                email: 'teamleader@example.com',
                passwordHash: 'password123',
                role: 'teamleader',
                orgId: org._id,
                firstName: 'Team',
                lastName: 'Leader',
                city: 'MB1',
                isActive: true,
                createdBy: systemOwner._id,
            });
            console.log('✅ Created teamleader:', teamleader.email);
        } else {
            console.log('ℹ️  Teamleader already exists:', teamleader.email);
        }

        // ===== Teammember =====
        let teammember = await User.findOne({ email: 'member@example.com' });
        if (!teammember) {
            teammember = await User.create({
                email: 'member@example.com',
                passwordHash: 'password123',
                role: 'teammember',
                orgId: org._id,
                firstName: 'Team',
                lastName: 'Member',
                isActive: true,
                createdBy: teamleader._id,
            });
            console.log('✅ Created teammember:', teammember.email);
        } else {
            console.log('ℹ️  Teammember already exists:', teammember.email);
        }

        // ===== Technical User =====
        let technical = await User.findOne({ email: 'technical@example.com' });
        if (!technical) {
            technical = await User.create({
                email: 'technical@example.com',
                passwordHash: 'password123',
                role: 'technical',
                orgId: org._id,
                firstName: 'Technical',
                lastName: 'User',
                isActive: true,
                createdBy: systemOwner._id,
            });
            console.log('✅ Created technical user:', technical.email);
        } else {
            console.log('ℹ️  Technical user already exists:', technical.email);
        }

        // ===== Systems =====
        const systemsList = [
            { name: 'HVAC Systems', description: 'Heating, ventilation, and air conditioning' },
            { name: 'Electrical', description: 'Electrical systems and components' },
            { name: 'Plumbing', description: 'Water and drainage systems' },
            { name: 'Appliances', description: 'Home and commercial appliances' },
        ];

        const createdSystems: Record<string, mongoose.Types.ObjectId> = {};
        for (const sys of systemsList) {
            let system = await Systems.findOne({ name: sys.name, orgId: org._id });
            if (!system) {
                system = await Systems.create({
                    ...sys,
                    orgId: org._id,
                });
                console.log('✅ Created system:', system.name);
            }
            createdSystems[sys.name] = system._id;
        }

        // ===== Sample Incidents & Solutions =====
        const sampleIncidents = [
            {
                title: 'AC Not Cooling Properly',
                description: 'The air conditioning unit is running but not producing cold air or cooling the room adequately.',
                keywords: ['ac', 'cooling', 'air conditioner', 'not cold', 'warm air'],
                symptoms: ['Unit running but room stays warm', 'Weak airflow from vents', 'Ice forming on coils'],
                systemName: 'HVAC Systems',
                priority: 'high' as const,
                solutions: [
                    {
                        title: 'Check and Replace Air Filter',
                        content: `## Steps to Check Air Filter

1. **Locate the air filter** - Usually found in the return air duct or air handler unit
2. **Turn off the AC system** before removing the filter
3. **Remove the filter** and inspect it
4. **Check for dirt buildup** - If you can't see light through it, it needs replacement
5. **Replace with a new filter** of the same size and MERV rating
6. **Turn the system back on** and check for improvement

## Tips
- Replace filters every 1-3 months
- Consider upgrading to a higher MERV rating for better filtration
- Keep spare filters on hand`,
                        estimatedTime: 15,
                        difficulty: 'easy' as const,
                        toolsRequired: ['Replacement filter'],
                    },
                    {
                        title: 'Clean Condenser Coils',
                        content: `## Steps to Clean Condenser Coils

1. **Turn off power** to the outdoor unit at the breaker
2. **Remove debris** from around the unit (leaves, grass, etc.)
3. **Use a garden hose** to gently spray the coils from inside out
4. **Apply coil cleaner** if heavily soiled
5. **Let the cleaner work** for 10-15 minutes
6. **Rinse thoroughly** with water
7. **Let dry completely** before restoring power

## Warning
- Never use a pressure washer - it can damage the fins`,
                        estimatedTime: 45,
                        difficulty: 'medium' as const,
                        toolsRequired: ['Garden hose', 'Coil cleaner', 'Fin comb'],
                    },
                ],
            },
            {
                title: 'Circuit Breaker Keeps Tripping',
                description: 'A circuit breaker in the electrical panel repeatedly trips and cuts power to part of the building.',
                keywords: ['breaker', 'tripping', 'power', 'electrical', 'circuit'],
                symptoms: ['Breaker in off position', 'Power loss to specific area', 'Breaker feels warm'],
                systemName: 'Electrical',
                priority: 'urgent' as const,
                solutions: [
                    {
                        title: 'Identify Overloaded Circuit',
                        content: `## Diagnostic Steps

1. **List all devices** on the affected circuit
2. **Unplug everything** on that circuit
3. **Reset the breaker** - flip fully off, then on
4. **Plug devices back in one at a time**
5. **Note which device** causes the trip
6. **Redistribute the load** or use a different circuit

## Common Causes
- Too many devices on one circuit
- Faulty appliance drawing excess current
- Space heaters or AC units on shared circuits

## When to Call a Professional
If the breaker trips with nothing plugged in, call an electrician immediately.`,
                        estimatedTime: 30,
                        difficulty: 'easy' as const,
                        toolsRequired: [],
                    },
                ],
            },
            {
                title: 'Leaking Faucet',
                description: 'Water is dripping from a faucet even when fully closed.',
                keywords: ['faucet', 'leak', 'drip', 'water', 'washer'],
                symptoms: ['Constant dripping', 'Water stains in sink', 'Higher water bill'],
                systemName: 'Plumbing',
                priority: 'medium' as const,
                solutions: [
                    {
                        title: 'Replace Faucet Washers',
                        content: `## Steps to Replace Washers

1. **Turn off water supply** under the sink
2. **Remove the faucet handle** - usually a screw under decorative cap
3. **Unscrew the packing nut** with an adjustable wrench
4. **Remove the stem** by pulling it out
5. **Locate the washer** at the bottom of the stem
6. **Remove old washer** and replace with exact same size
7. **Reassemble** in reverse order
8. **Turn water back on** and test

## Tips
- Take the old washer to the hardware store to ensure correct match
- Replace both hot and cold washers at the same time`,
                        estimatedTime: 30,
                        difficulty: 'medium' as const,
                        toolsRequired: ['Adjustable wrench', 'Screwdriver', 'Replacement washers'],
                    },
                ],
            },
        ];

        for (const incidentData of sampleIncidents) {
            const existingIncident = await Incident.findOne({ title: incidentData.title, orgId: org._id });

            if (!existingIncident) {
                const newIncident = await Incident.create({
                    orgId: org._id,
                    systemId: createdSystems[incidentData.systemName],
                    title: incidentData.title,
                    description: incidentData.description,
                    keywords: incidentData.keywords,
                    symptoms: incidentData.symptoms,
                    priority: incidentData.priority,
                    isActive: true,
                    createdBy: teamleader._id,
                });
                console.log('✅ Created incident:', newIncident.title);

                for (const solData of incidentData.solutions) {
                    await Solution.create({
                        orgId: org._id,
                        incidentId: newIncident._id,
                        title: solData.title,
                        content: solData.content,
                        estimatedTime: solData.estimatedTime,
                        difficulty: solData.difficulty,
                        toolsRequired: solData.toolsRequired,
                        isActive: true,
                        createdBy: teamleader._id,
                    });
                    console.log('  ✅ Created solution:', solData.title);
                }
            }
        }

        console.log('\n🎉 Seed completed successfully!');
        console.log('\n📝 Test Accounts:');
        console.log('  ┌──────────────────┬──────────────────────┬──────────────┐');
        console.log('  │ Role             │ Email                │ Password     │');
        console.log('  ├──────────────────┼──────────────────────┼──────────────┤');
        console.log('  │ System Owner     │ owner@example.com    │ password123  │');
        console.log('  │ Teamleader       │teamleader@example.com│ password123  │');
        console.log('  │ Teammember       │ member@example.com   │ password123  │');
        console.log('  │ Technical        │ technical@example.com│ password123  │');
        console.log('  └──────────────────┴──────────────────────┴──────────────┘');

        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        console.error('❌ Seed failed:', error);
        process.exit(1);
    }
}

seed();
