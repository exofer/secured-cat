// Help Center View Module — Setup Guide (default) + API Docs
const HelpCenterView = {
  _activeTab: 'guide',

  render(tab) {
    if (tab === 'api-docs' || tab === 'guide') {
      this._activeTab = tab;
    }
    const container = document.getElementById('view-content');
    if (!container) return;

    const isGuide = this._activeTab !== 'api-docs';

    container.innerHTML = `
      <div class="sc-page sc-help-shell">
        <aside class="sc-help-nav" aria-label="Help Center navigation">
          <div class="sc-help-nav-head">
            <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#book"/></svg>
            <span>Help Center</span>
          </div>
          <nav class="sc-help-nav-list">
            <button type="button"
                    class="sc-help-nav-item ${isGuide ? 'is-active' : ''}"
                    aria-current="${isGuide ? 'page' : 'false'}"
                    onclick="HelpCenterView.setTab('guide')">
              <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#book"/></svg>
              <span>Setup Guide</span>
            </button>
            <button type="button"
                    class="sc-help-nav-item ${!isGuide ? 'is-active' : ''}"
                    aria-current="${!isGuide ? 'page' : 'false'}"
                    onclick="HelpCenterView.setTab('api-docs')">
              <svg class="sc-ic" width="16" height="16" aria-hidden="true"><use href="/assets/icons/sprite.svg#code-file"/></svg>
              <span>API Docs</span>
            </button>
          </nav>
        </aside>

        <section class="sc-help-content" id="sc-help-pane" aria-live="polite"></section>
      </div>
    `;

    this._renderPane();
  },

  _renderPane() {
    const pane = document.getElementById('sc-help-pane');
    if (!pane) return;
    if (this._activeTab === 'api-docs') {
      if (typeof ApiDocsView !== 'undefined' && typeof ApiDocsView.renderInto === 'function') {
        ApiDocsView.renderInto(pane, { standalone: false });
      }
    } else {
      if (typeof GuideView !== 'undefined' && typeof GuideView.renderInto === 'function') {
        GuideView.renderInto(pane);
      }
    }
  },

  setTab(tab) {
    this._activeTab = tab === 'api-docs' ? 'api-docs' : 'guide';
    if (typeof App !== 'undefined') {
      App._suppressHashChange = true;
      window.location.hash = this._activeTab === 'api-docs' ? 'help/api-docs' : 'help';
    }
    this.render(this._activeTab);
  }
};

window.HelpCenterView = HelpCenterView;
