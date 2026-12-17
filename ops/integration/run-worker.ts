import pg from 'pg';
import { runOne } from '../../server/previewWorker.js';
if(process.env.D10_INTEGRATION_PREVIEW!=='1'||!process.env.D10_INTEGRATION_DATABASE_URL)throw new Error('Preview worker disabled');
const db=new pg.Pool({connectionString:process.env.D10_INTEGRATION_DATABASE_URL,max:3,connectionTimeoutMillis:4000,statement_timeout:8000});
try {await runOne(db)} finally {await db.end()}
