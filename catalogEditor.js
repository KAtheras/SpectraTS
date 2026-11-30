(function () {
  const deps = () => window.catalogEditorDeps || {};

  function clientByName(name) {
    const { state } = deps();
    const target = typeof name === "string" ? name.trim().toLowerCase() : "";
    if (!target) return null;
    return state.clients.find((client) => client.name.toLowerCase() === target) || null;
  }

  function emptyClientDetails(name) {
    return {
      name: name || "",
      businessContactFirstName: "",
      businessContactLastName: "",
      businessContactEmail: "",
      businessContactPhone: "",
      clientAddress: "",
      adminContactFirstName: "",
      adminContactLastName: "",
      adminContactEmail: "",
      adminContactPhone: "",
      officeId: "",
    };
  }

  function buildClientEditorValues(name) {
    const existing = clientByName(name) || {};
    return {
      ...emptyClientDetails(existing.name || name),
      ...existing,
    };
  }

  function applyClientNameChange(previousName, nextName) {
    const { state } = deps();
    const prev = (previousName || "").trim();
    const next = (nextName || "").trim();
    if (!next) return;
    if (state.selectedCatalogClient === prev) {
      state.selectedCatalogClient = next;
    }
    if (state.filters.client === prev) {
      state.filters.client = next;
    }
    if (state.expenseFilters?.client === prev) {
      state.expenseFilters.client = next;
    }
  }

  function openClientEditor({ mode, clientName }) {
    const { state, postHeight } = deps();
    const editorMode = mode === "edit" ? "edit" : "create";
    const values = buildClientEditorValues(clientName || "");
    state.clientEditor = {
      mode: editorMode,
      originalName: values.name || clientName || "",
      values,
    };
    renderClientEditor();
    postHeight();
  }

  function closeClientEditor() {
    const { state, refs } = deps();
    state.clientEditor = null;
    if (refs.clientEditor) {
      refs.clientEditor.innerHTML = "";
    }
  }

  function renderStateOptions(selected) {
    const { US_STATES } = deps();
    const current = (selected || "").toUpperCase();
    return ['<option value=""></option>', ...US_STATES.map((state) => {
      const isSelected = state === current ? "selected" : "";
      return `<option value="${state}" ${isSelected}>${state}</option>`;
    })].join("");
  }

  function setFieldError(form, name, isError) {
    const { field } = deps();
    const input = field(form, name);
    if (!input) return;
    input.classList.toggle("field-error", Boolean(isError));
  }

  function setClientEditorMessage(form, message) {
    const el = form?.querySelector?.("[data-client-editor-message]");
    if (!el) return;
    el.textContent = message || "";
    el.hidden = !message;
    el.dataset.error = message ? "true" : "false";
  }

  function renderClientEditor() {
    const { refs, state, escapeHtml } = deps();
    if (!refs.clientEditor) return;
    const editor = state.clientEditor;
    if (!editor) {
      refs.clientEditor.innerHTML = "";
      refs.clientEditor.hidden = true;
      return;
    }

    refs.clientEditor.hidden = false;
    const values = editor.values || {};
    const isActive = values?.isActive ?? values?.is_active ?? true;
    const canManageLifecycle = Boolean(state.permissions?.manage_clients_lifecycle);
    const isEditable = Boolean(state.permissions?.edit_clients) && isActive;
    const saveLabel = editor.mode === "edit" ? "Save client" : "Create client";
    const title = editor.mode === "edit" ? "Edit client" : "New client";
    const disabledAttr = isEditable ? "" : "disabled";
    const officeOptions = [
      '<option value="">No office</option>',
      ...(state.officeLocations || []).map(function (loc) {
        const id = loc.id != null ? String(loc.id) : "";
        const selected = id === String(values.officeId || "") ? "selected" : "";
        return `<option value="${escapeHtml(id)}" ${selected}>${escapeHtml(loc.name)}</option>`;
      }),
    ].join("");

    refs.clientEditor.innerHTML = `
      <div class="client-editor-overlay" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <form class="client-editor-card" data-client-editor-form="${escapeHtml(editor.mode)}">
          <p class="client-editor-message" data-client-editor-message hidden></p>
          <div class="client-editor-grid">
            <div class="client-editor-row client-editor-top-row">
              <div class="client-editor-row-fields client-editor-row-fields-top">
                <label class="client-editor-field">
                  <span>Client name</span>
                  <input type="text" name="client_name" value="${escapeHtml(values.name || "")}" ${disabledAttr} required />
                </label>
                <label class="client-editor-field">
                  <span>Office</span>
                  <select name="office_id" ${disabledAttr}>${officeOptions}</select>
                </label>
              </div>
            </div>
            <div class="client-editor-row">
              <div class="client-editor-row-label">Business Contact</div>
              <div class="client-editor-row-fields">
                <label class="client-editor-field">
                  <span>Name</span>
                  <input type="text" name="business_contact_name" value="${escapeHtml(values.businessContactName || "")}" ${disabledAttr} />
                </label>
                <label class="client-editor-field">
                  <span>Email</span>
                  <input type="email" name="business_contact_email" value="${escapeHtml(values.businessContactEmail || "")}" ${disabledAttr} />
                </label>
                <label class="client-editor-field">
                  <span>Phone</span>
                  <input type="tel" name="business_contact_phone" value="${escapeHtml(values.businessContactPhone || "")}" ${disabledAttr} />
                </label>
              </div>
            </div>
            <div class="client-editor-row">
              <div class="client-editor-row-label client-editor-row-label-with-toggle">
                <span>Billing Contact</span>
                <label class="rules-toggle client-editor-same-contact-toggle">
                  <input
                    type="checkbox"
                    name="billing_same_as_business"
                    data-billing-same-as-business
                    ${disabledAttr}
                  />
                  <span>Same as Business Contact</span>
                </label>
              </div>
              <div class="client-editor-row-fields">
                <label class="client-editor-field">
                  <span>Name</span>
                  <input type="text" name="billing_contact_name" value="${escapeHtml(values.billingContactName || "")}" ${disabledAttr} />
                </label>
                <label class="client-editor-field">
                  <span>Email</span>
                  <input type="email" name="billing_contact_email" value="${escapeHtml(values.billingContactEmail || "")}" ${disabledAttr} />
                </label>
                <label class="client-editor-field">
                  <span>Phone</span>
                  <input type="tel" name="billing_contact_phone" value="${escapeHtml(values.billingContactPhone || "")}" ${disabledAttr} />
                </label>
              </div>
            </div>
            <div class="client-editor-row">
              <div class="client-editor-row-label">Address</div>
              <div class="client-editor-row-fields client-editor-row-fields-address">
                <label class="client-editor-field">
                  <span>Street</span>
                  <input type="text" name="address_street" value="${escapeHtml(values.addressStreet || "")}" ${disabledAttr} />
                </label>
                <label class="client-editor-field">
                  <span>City</span>
                  <input type="text" name="address_city" value="${escapeHtml(values.addressCity || "")}" ${disabledAttr} />
                </label>
                <div class="client-editor-third-pair">
                  <label class="client-editor-field">
                    <span>State</span>
                    <select name="address_state" ${disabledAttr}>
                      ${renderStateOptions(values.addressState)}
                    </select>
                  </label>
                  <label class="client-editor-field">
                    <span>Zip code</span>
                    <input type="text" name="address_postal" value="${escapeHtml(values.addressPostal || "")}" ${disabledAttr} />
                  </label>
                </div>
              </div>
            </div>
          </div>
          <div class="client-editor-actions">
            <div class="client-editor-actions-left">
              ${editor.mode === "edit" && canManageLifecycle
                ? `<button type="button" class="button button-ghost" data-client-lifecycle-action>${isActive ? "Deactivate Client" : "Reactivate Client"}</button>`
                : ""}
              ${editor.mode === "edit" && canManageLifecycle && !isActive
                ? '<button type="button" class="button button-ghost project-remove-action" data-client-remove-action>Permanently Remove Client</button>'
                : ""}
            </div>
            <div class="client-editor-actions-right">
              <button type="button" class="button button-ghost" data-cancel-client>Close</button>
              <button type="submit" class="button" ${disabledAttr}>${escapeHtml(saveLabel)}</button>
            </div>
          </div>
        </form>
      </div>
    `;
  }

  function renderCatalogAside() {
    const {
      renderCatalogLists,
      refs,
      state,
      visibleCatalogClientNames,
      visibleCatalogProjectNames,
      isClientActive,
      isProjectActive,
      projectHours,
      formatNameList,
      userNamesForIds,
      projectTeamAssignments,
      escapeHtml,
      field,
      ensureCatalogSelection,
    } = deps();
    if (!renderCatalogLists) {
      return;
    }
    renderClientEditor();
    renderCatalogLists({
      refs,
      state,
      visibleCatalogClientNames,
      visibleCatalogProjectNames,
      isClientActive,
      isProjectActive,
      projectHours,
      formatNameList,
      userNamesForIds,
      projectTeamAssignments,
      escapeHtml,
      field,
      ensureCatalogSelection,
    });
  }

  function readClientEditorForm(form) {
    const formData = new FormData(form);
    const value = (name) => {
      const raw = formData.get(name);
      return typeof raw === "string" ? raw.trim() : "";
    };
    const validatePhone = (phone) => {
      const digits = (phone || "").replace(/\\D/g, "");
      return digits.length === 10 ? phone.trim() : "";
    };
    return {
      name: value("client_name"),
      officeId: value("office_id"),
      businessContactName: value("business_contact_name"),
      businessContactEmail: value("business_contact_email"),
      businessContactPhone: validatePhone(value("business_contact_phone")),
      billingContactName: value("billing_contact_name"),
      billingContactEmail: value("billing_contact_email"),
      billingContactPhone: validatePhone(value("billing_contact_phone")),
      addressStreet: value("address_street"),
      addressCity: value("address_city"),
      addressState: value("address_state"),
      addressPostal: value("address_postal"),
    };
  }

  function normalizeCatalog(catalog, fallbackToDefault = true) {
    const { uniqueValues, DEFAULT_CLIENT_PROJECTS } = deps();
    const source =
      catalog && typeof catalog === "object"
        ? catalog
        : fallbackToDefault
          ? DEFAULT_CLIENT_PROJECTS
          : {};
    const normalized = {};

    Object.entries(source).forEach(function ([client, projects]) {
      const clientName = typeof client === "string" ? client.trim() : "";
      if (!clientName) {
        return;
      }

      const normalizedProjects = uniqueValues(
        Array.isArray(projects)
          ? projects.map((project) => (typeof project === "string" ? project.trim() : ""))
          : []
      );

      normalized[clientName] = normalizedProjects;
    });

    return Object.keys(normalized).length
      ? normalized
      : fallbackToDefault
        ? { ...DEFAULT_CLIENT_PROJECTS }
        : {};
  }

  function normalizeClient(client) {
    if (!client || typeof client !== "object") return null;
    const name = typeof client.name === "string" ? client.name.trim() : "";
    if (!name) return null;
    const clean = (value) => (typeof value === "string" ? value.trim() : "");
    const cleanId = (value) => (value === null || value === undefined ? "" : String(value).trim());
    const billingName =
      clean(client.billingContactName || client.billing_contact_name) ||
      clean(
        [client.adminContactFirstName, client.admin_contact_first_name, client.adminContactLastName, client.admin_contact_last_name]
          .filter(Boolean)
          .join(" ")
      );
    const clientLeadId = cleanId(client.clientLeadId ?? client.client_lead_id);
    return {
      id: client.id,
      name,
      isActive: client?.isActive ?? client?.is_active ?? true,
      is_active: client?.isActive ?? client?.is_active ?? true,
      businessContactName: clean(
        client.businessContactName ||
          client.business_contact_name ||
          [client.businessContactFirstName, client.business_contact_first_name, client.businessContactLastName, client.business_contact_last_name]
            .filter(Boolean)
            .join(" ")
      ),
      businessContactEmail: clean(client.businessContactEmail || client.business_contact_email),
      businessContactPhone: clean(client.businessContactPhone || client.business_contact_phone),
      billingContactName: billingName,
      billingContactEmail: clean(client.billingContactEmail || client.billing_contact_email || client.adminContactEmail || client.admin_contact_email),
      billingContactPhone: clean(client.billingContactPhone || client.billing_contact_phone || client.adminContactPhone || client.admin_contact_phone),
      addressStreet: clean(client.addressStreet || client.address_street || client.clientAddress || client.client_address),
      addressCity: clean(client.addressCity || client.address_city),
      addressState: clean(client.addressState || client.address_state),
      addressPostal: clean(client.addressPostal || client.address_postal),
      officeId: clean(client.officeId || client.office_id),
      clientLeadId: clientLeadId || null,
      client_lead_id: clientLeadId || null,
      clientLeadName: clean(client.clientLeadName || client.client_lead_name),
    };
  }

  function normalizeEntry(entry) {
    const { state, isValidDateString, today } = deps();
    if (!entry || typeof entry !== "object") {
      return null;
    }

    const normalizedProject = typeof entry.project === "string" ? entry.project.trim() : "";
    const normalizedClient =
      typeof entry.client === "string" && entry.client.trim()
        ? entry.client.trim()
        : normalizedProject
          ? "Unassigned Client"
          : "";

    const hours = Number(entry.hours);
    const createdAt =
      typeof entry.createdAt === "string" && entry.createdAt
        ? entry.createdAt
        : new Date().toISOString();
    const updatedAt =
      typeof entry.updatedAt === "string" && entry.updatedAt
        ? entry.updatedAt
        : createdAt;
    const status =
      typeof entry.status === "string" && entry.status.toLowerCase() === "approved"
        ? "approved"
        : "pending";
    const billable =
      typeof entry.billable === "boolean"
        ? entry.billable
        : !(typeof entry.nonBillable === "boolean" ? entry.nonBillable : false);

    return {
      id: typeof entry.id === "string" && entry.id ? entry.id : crypto.randomUUID(),
      userId: entry.userId || entry.user_id || "",
      projectId: entry.projectId || entry.project_id || null,
      chargeCenterId: entry.chargeCenterId || entry.charge_center_id || null,
      user:
        typeof entry.user === "string" && entry.user.trim()
          ? entry.user.trim()
          : state.currentUser?.displayName || "",
      date: isValidDateString(entry.date) ? entry.date : today,
      client: normalizedClient,
      project: normalizedProject,
      task: typeof entry.task === "string" ? entry.task.trim() : "",
      hours: Number.isFinite(hours) ? hours : 0,
      notes: typeof entry.notes === "string" ? entry.notes.trim() : "",
      requestNote: typeof entry.requestNote === "string" ? entry.requestNote.trim() : "",
      createdAt,
      updatedAt,
      status,
      billable,
    };
  }

  function normalizeExpense(expense) {
    const { today } = deps();
    if (!expense || typeof expense !== "object") return null;
    const createdAt =
      typeof expense.createdAt === "string" && expense.createdAt
        ? expense.createdAt
        : new Date().toISOString();
    const updatedAt =
      typeof expense.updatedAt === "string" && expense.updatedAt
        ? expense.updatedAt
        : createdAt;
    const status =
      typeof expense.status === "string" && expense.status.toLowerCase() === "approved"
        ? "approved"
        : "pending";
    const amount = Number(expense.amount);
    const billableRaw =
      expense.isBillable !== undefined
        ? expense.isBillable
        : expense.is_billable !== undefined
          ? expense.is_billable
          : undefined;
    const isBillable =
      billableRaw === false || billableRaw === 0 || billableRaw === "0"
        ? false
        : true;

    return {
      id: typeof expense.id === "string" && expense.id ? expense.id : crypto.randomUUID(),
      userId: expense.userId || expense.user_id || "",
      clientName: expense.clientName || expense.client_name || "",
      projectName: expense.projectName || expense.project_name || "",
      expenseDate: expense.expenseDate || expense.expense_date || today,
      category: expense.category || "",
      amount: Number.isFinite(amount) ? amount : 0,
      isBillable,
      notes: typeof expense.notes === "string" ? expense.notes : "",
      requestNote: typeof expense.requestNote === "string" ? expense.requestNote.trim() : "",
      status,
      approvedAt: expense.approvedAt || expense.approved_at || null,
      createdAt,
      updatedAt,
    };
  }

  function ensureCatalogSelection() {
    const { state, visibleCatalogClientNames } = deps();
    const clients = visibleCatalogClientNames(state.currentUser, { forCatalogView: true });
    if (!clients.length) {
      state.selectedCatalogClient = "";
      return;
    }

    if (!clients.includes(state.selectedCatalogClient)) {
      state.selectedCatalogClient = clients[0];
    }
  }

  function syncFormCatalogsUI(selection) {
    const {
      refs,
      state,
      field,
      entryUserOptions,
      visibleCatalogClientNames,
      visibleCatalogProjectNames,
      isStaff,
      isValidDateString,
      populateSelect,
      uniqueValues,
      escapeHtml,
      syncFormCatalogs,
      assignedProjectTuplesForCurrentUser,
    } = deps();
    const selectedUserName = selection?.user || "";
    const targetUser =
      selectedUserName && state.users.length
        ? state.users.find((u) => u.displayName === selectedUserName) || state.currentUser
        : state.currentUser;

    syncFormCatalogs?.(
      {
        refs,
        state,
        field,
        entryUserOptions,
        visibleCatalogClientNames,
        visibleCatalogProjectNames,
        targetUser,
        isStaff,
        isValidDateString,
        populateSelect,
        uniqueValues,
        escapeHtml,
        assignedProjectTuplesForCurrentUser,
      },
      selection
    );
  }

  function syncFilterCatalogsUI(selection) {
    const {
      refs,
      state,
      field,
      isStaff,
      isManager,
      availableUsers,
      defaultFilterUser,
      allowedClientsForUser,
      clientNames,
      allowedProjectsForClient,
      projectNames,
      populateSelect,
      uniqueValues,
      escapeHtml,
      formatDisplayDate,
      syncFilterDatePicker,
      isAdmin,
      effectiveScopeUser,
      isValidDateString,
      currentEntries,
      syncFilterCatalogs,
    } = deps();
    syncFilterCatalogs?.(
      {
        refs,
        state,
        field,
        isStaff,
        isManager,
        availableUsers,
        defaultFilterUser,
        allowedClientsForUser,
        clientNames,
        allowedProjectsForClient,
        projectNames,
        populateSelect,
        uniqueValues,
        escapeHtml,
        formatDisplayDate,
        syncFilterDatePicker,
        isAdmin,
        effectiveScopeUser,
        isValidDateString,
        currentEntries,
      },
      selection
    );
  }

  function syncExpenseFilterCatalogsUI(selection) {
    const {
      refs,
      setSelectOptionsWithPlaceholder,
      getUserById,
      escapeHtml,
      currentExpenses,
      uniqueValues,
      effectiveScopeUser,
      allowedClientsForUser,
      allowedProjectsForClient,
      clientNames,
      projectNames,
      availableUsers,
    } = deps();
    const selectedUserId = selection?.user || "";
    const selectedClient = selection?.client || "";
    const selectedProject = selection?.project || "";
    const scopeUser =
      typeof effectiveScopeUser === "function" ? effectiveScopeUser() : null;

    const expenseRows =
      typeof currentExpenses === "function"
        ? currentExpenses({
            user: "",
            client: "",
            project: "",
            from: "",
            to: "",
            search: "",
          })
        : [];
    if (refs.expenseFilterUser) {
      const users = uniqueValues(
        [
          ...expenseRows.map((row) => row.userId).filter(Boolean),
          ...(typeof availableUsers === "function" ? availableUsers() : []).map((user) => user?.id).filter(Boolean),
          scopeUser?.id || "",
        ]
      )
        .map((id) => ({
          label: getUserById?.(id)?.displayName || id,
          value: id,
        }))
        .sort((a, b) => a.label.localeCompare(b.label));
      const currentMemberId = String(scopeUser?.id || "").trim();
      if (currentMemberId && !users.some((item) => item.value === currentMemberId)) {
        users.unshift({
          label: scopeUser?.displayName || currentMemberId,
          value: currentMemberId,
        });
      }
      const userIds = users.map((item) => item.value);
      const nextSelectedUserBase = userIds.includes(selectedUserId) ? selectedUserId : "";
      const nextSelectedUser =
        !nextSelectedUserBase && users.length === 1 ? users[0].value : nextSelectedUserBase;
      const scopedMembers = users.filter((item) => item.value !== currentMemberId);
      refs.expenseFilterUser.innerHTML = [
        currentMemberId
          ? `<option value="${escapeHtml(currentMemberId)}">${escapeHtml(
              scopeUser?.displayName || currentMemberId
            )}</option>`
          : "",
        '<option value="">All members</option>',
        scopedMembers.length
          ? `<optgroup label="Members in scope">${scopedMembers
              .map(
                (item) =>
                  `<option value="${escapeHtml(item.value)}">${escapeHtml(item.label)}</option>`
              )
              .join("")}</optgroup>`
          : "",
      ].join("");
      refs.expenseFilterUser.value = nextSelectedUser;
      selection = {
        ...(selection || {}),
        user: nextSelectedUser,
      };
    }

    const selectedUser = selection?.user || "";
    const userScopedRows = selectedUser
      ? expenseRows.filter((row) => row.userId === selectedUser)
      : expenseRows;
    const selectedUserRecord = getUserById?.(selectedUser) || scopeUser;
    const referenceClients = selectedUser && typeof allowedClientsForUser === "function"
      ? allowedClientsForUser(selectedUserRecord)
      : typeof clientNames === "function" ? clientNames() : [];
    const clientsRaw = uniqueValues([
      ...referenceClients,
      ...userScopedRows.map((row) => row.clientName).filter(Boolean),
    ]);
    const clients = [
      ...clientsRaw
        .filter((client) => client !== "Internal")
        .sort((a, b) => a.localeCompare(b)),
      ...(clientsRaw.includes("Internal") ? ["Internal"] : []),
    ];
    const nextSelectedClientBase = clients.includes(selectedClient) ? selectedClient : "";
    const nextSelectedClient =
      !nextSelectedClientBase && clients.length === 1 ? clients[0] : nextSelectedClientBase;

    if (refs.expenseFilterClient) {
      setSelectOptionsWithPlaceholder(
        { escapeHtml },
        refs.expenseFilterClient,
        clients,
        nextSelectedClient,
        "All clients"
      );
    }

    if (refs.expenseFilterProject) {
      const allowProjectSelection = Boolean(nextSelectedClient);
      const referenceProjects = allowProjectSelection && typeof allowedProjectsForClient === "function"
        ? allowedProjectsForClient(selectedUserRecord, nextSelectedClient)
        : allowProjectSelection && typeof projectNames === "function" ? projectNames(nextSelectedClient) : [];
      const projects = uniqueValues([
        ...referenceProjects,
        ...userScopedRows
          .filter((row) => allowProjectSelection && row.clientName === nextSelectedClient)
          .map((row) => row.projectName)
          .filter(Boolean),
      ]);
      const nextSelectedProjectBase = projects.includes(selectedProject) ? selectedProject : "";
      const nextSelectedProject =
        !nextSelectedProjectBase && projects.length === 1 ? projects[0] : nextSelectedProjectBase;
      const placeholder = allowProjectSelection
        ? "All projects"
        : "Select client (for project entries)";
      setSelectOptionsWithPlaceholder(
        { escapeHtml },
        refs.expenseFilterProject,
        projects,
        nextSelectedProject,
        placeholder
      );
      refs.expenseFilterProject.disabled = !allowProjectSelection;
      if (!allowProjectSelection) {
        refs.expenseFilterProject.value = "";
      }
    }
  }

  window.catalogEditor = {
    emptyClientDetails,
    buildClientEditorValues,
    applyClientNameChange,
    openClientEditor,
    closeClientEditor,
    renderStateOptions,
    setFieldError,
    setClientEditorMessage,
    renderClientEditor,
    renderCatalogAside,
    readClientEditorForm,
    clientByName,
    normalizeCatalog,
    normalizeClient,
    normalizeEntry,
    normalizeExpense,
    ensureCatalogSelection,
    syncFormCatalogsUI,
    syncFilterCatalogsUI,
    syncExpenseFilterCatalogsUI,
  };
})();
