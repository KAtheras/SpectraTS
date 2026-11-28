"use strict";

module.exports = {
  id: "007_validate_assignment_tenant_isolation",
  async up(sql) {
    // Remove legacy assignment rows whose user belongs to another account.
    // New writes are already protected by composite account/user foreign keys.
    await sql`
      DELETE FROM project_members pm
      USING users u
      WHERE pm.user_id = u.id
        AND pm.account_id IS DISTINCT FROM u.account_id
    `;
    await sql`
      DELETE FROM manager_projects mp
      USING users u
      WHERE mp.manager_id = u.id
        AND mp.account_id IS DISTINCT FROM u.account_id
    `;
    await sql`
      DELETE FROM manager_clients mc
      USING users u
      WHERE mc.manager_id = u.id
        AND mc.account_id IS DISTINCT FROM u.account_id
    `;

    await sql`ALTER TABLE project_members VALIDATE CONSTRAINT project_members_account_user_fk`;
    await sql`ALTER TABLE manager_projects VALIDATE CONSTRAINT manager_projects_account_manager_fk`;
    await sql`ALTER TABLE manager_clients VALIDATE CONSTRAINT manager_clients_account_manager_fk`;
  },
};
