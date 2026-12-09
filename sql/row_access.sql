-- Example row access (BigQuery dialect): an employee sees their own rows; their People Manager sees them too.
-- Assumes users sign in with SSO so SESSION_USER() is the person. The sample app has no sign-in and re-checks the
-- same rule in lib/model/access.ts.
CREATE OR REPLACE ROW ACCESS POLICY self_or_manager ON comp.fct_token_grants
GRANT TO ("domain:example.com")
FILTER USING (employee_id IN (
  SELECT e.employee_id FROM comp.dim_employee e
  LEFT JOIN comp.dim_employee m ON m.employee_id = e.manager_id
  WHERE e.work_email = SESSION_USER() OR m.work_email = SESSION_USER()));
-- Repeat for fct_token_vesting, fct_salary_history, fct_token_distribution and fct_performance_rating
-- (ratings are sensitive: same self_or_manager rule).
