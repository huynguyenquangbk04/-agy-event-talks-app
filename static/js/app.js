// State Management
let appState = {
    releases: [],
    searchQuery: '',
    activeCategory: 'all',
    selectedUpdate: null
};

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = document.getElementById('refresh-icon');
const lastUpdatedText = document.querySelector('.last-updated-text');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search');
const filterBadgesContainer = document.getElementById('filter-badges');
const skeletonLoader = document.getElementById('skeleton-loader');
const errorState = document.getElementById('error-state');
const errorMessage = document.getElementById('error-message');
const retryBtn = document.getElementById('retry-btn');
const emptyState = document.getElementById('empty-state');
const resetFiltersBtn = document.getElementById('reset-filters-btn');
const feedContent = document.getElementById('feed-content');

// Modal DOM Elements
const tweetModal = document.getElementById('tweet-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const modalUpdateCategory = document.getElementById('modal-update-category');
const modalUpdateDate = document.getElementById('modal-update-date');
const modalUpdateSnippet = document.getElementById('modal-update-snippet');
const tweetTextarea = document.getElementById('tweet-textarea');
const tweetLimitBar = document.getElementById('tweet-limit-bar');
const charCounter = document.getElementById('char-counter');
const modalTweetBtn = document.getElementById('modal-tweet-btn');
const toastContainer = document.getElementById('toast-container');

// Normalize categories for styling and filtering
function getNormalizedCategory(category) {
    if (!category) return 'general';
    const cat = category.toLowerCase().trim();
    if (cat.includes('feature')) return 'feature';
    if (cat.includes('announcement') || cat.includes('notice')) return 'announcement';
    if (cat.includes('issue') || cat.includes('fix') || cat.includes('resolved') || cat.includes('bug')) return 'issue';
    if (cat.includes('deprecation') || cat.includes('deprecated')) return 'deprecation';
    return 'general';
}

// Map categories to FontAwesome icons
function getCategoryIcon(category) {
    const norm = getNormalizedCategory(category);
    switch (norm) {
        case 'feature': return 'fa-solid fa-wand-magic-sparkles';
        case 'announcement': return 'fa-solid fa-bullhorn';
        case 'issue': return 'fa-solid fa-bug-slash';
        case 'deprecation': return 'fa-solid fa-triangle-exclamation';
        default: return 'fa-solid fa-circle-info';
    }
}

// Map normalized category to user-friendly label
function getCategoryLabel(category) {
    const norm = getNormalizedCategory(category);
    return norm.charAt(0).toUpperCase() + norm.slice(1);
}

// Show toast notifications
function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconClass = 'fa-circle-info';
    if (type === 'success') iconClass = 'fa-circle-check';
    if (type === 'error') iconClass = 'fa-triangle-exclamation';
    
    toast.innerHTML = `
        <i class="fa-solid ${iconClass}"></i>
        <span>${message}</span>
    `;
    
    toastContainer.appendChild(toast);
    
    // Auto remove toast
    setTimeout(() => {
        toast.classList.add('slide-out');
        toast.addEventListener('transitionend', () => toast.remove());
    }, 4000);
}

// Fetch releases from Python backend API
async function fetchReleases(forceRefresh = false) {
    // Show spinner and skeleton
    refreshIcon.classList.add('spin');
    refreshBtn.disabled = true;
    skeletonLoader.classList.remove('hidden');
    feedContent.classList.add('hidden');
    errorState.classList.add('hidden');
    emptyState.classList.add('hidden');

    try {
        const url = `/api/releases?refresh=${forceRefresh}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.success) {
            appState.releases = data.releases;
            lastUpdatedText.textContent = `Last Updated: ${data.last_updated} ${data.is_cached ? '(Cached)' : ''}`;
            
            if (data.warning) {
                showToast(data.warning, 'warning');
            } else if (forceRefresh) {
                showToast('Release notes updated successfully!', 'success');
            }
            
            renderFeed();
        } else {
            throw new Error(data.error || 'Failed to fetch release notes');
        }
    } catch (err) {
        console.error('Error fetching release notes:', err);
        errorMessage.textContent = `Error: ${err.message}. Please verify the network connection or backend Flask status.`;
        errorState.classList.remove('hidden');
        skeletonLoader.classList.add('hidden');
        showToast('Failed to refresh release notes', 'error');
    } finally {
        refreshIcon.classList.remove('spin');
        refreshBtn.disabled = false;
    }
}

// Filter and Render Feed
function renderFeed() {
    const { releases, searchQuery, activeCategory } = appState;
    feedContent.innerHTML = '';
    
    let totalRenderedUpdates = 0;
    
    // Process each release date card
    releases.forEach((release, cardIndex) => {
        // Filter updates inside the card
        const filteredUpdates = release.updates.filter(update => {
            // Filter by category
            const normalizedCat = getNormalizedCategory(update.category);
            const matchesCategory = activeCategory === 'all' || normalizedCat === activeCategory;
            
            // Filter by search query
            const searchLower = searchQuery.toLowerCase();
            const matchesSearch = !searchQuery || 
                                  release.date.toLowerCase().includes(searchLower) ||
                                  update.category.toLowerCase().includes(searchLower) ||
                                  update.plain_text.toLowerCase().includes(searchLower);
                                  
            return matchesCategory && matchesSearch;
        });

        // Skip cards with no matching updates
        if (filteredUpdates.length === 0) return;
        
        totalRenderedUpdates += filteredUpdates.length;

        // Create Release Card Element
        const card = document.createElement('article');
        card.className = 'release-card';
        
        // Header
        const header = document.createElement('div');
        header.className = 'release-header';
        header.innerHTML = `
            <div class="release-date">
                <i class="fa-regular fa-calendar-days"></i>
                <h2>${release.date}</h2>
            </div>
            <a href="${release.link}" target="_blank" rel="noopener noreferrer" class="release-source-link">
                Source <i class="fa-solid fa-arrow-up-right-from-square"></i>
            </a>
        `;
        card.appendChild(header);

        // Updates Container
        const updatesContainer = document.createElement('div');
        updatesContainer.className = 'release-updates';

        filteredUpdates.forEach((update, updateIndex) => {
            const normalizedCat = getNormalizedCategory(update.category);
            const updateItem = document.createElement('div');
            updateItem.className = `update-item cat-${normalizedCat}`;
            
            // Generate visual category icon and badge class
            const badgeClass = `cat-badge-${normalizedCat}`;
            const iconClass = getCategoryIcon(update.category);
            const categoryLabel = getCategoryLabel(update.category);

            updateItem.innerHTML = `
                <div class="update-meta">
                    <span class="category-badge ${badgeClass}">
                        <i class="${iconClass}"></i> ${categoryLabel}
                    </span>
                    <button class="tweet-action-btn" title="Prepare post on X/Twitter">
                        <i class="fa-brands fa-x-twitter"></i> Select to Tweet
                    </button>
                </div>
                <div class="update-content">
                    ${update.content_html}
                </div>
            `;

            // Tweet button click handler
            const tweetBtn = updateItem.querySelector('.tweet-action-btn');
            tweetBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                
                // Toggle visual selected class
                document.querySelectorAll('.update-item').forEach(el => el.classList.remove('selected'));
                updateItem.classList.add('selected');
                
                openTweetComposer(release, update);
            });

            updatesContainer.appendChild(updateItem);
        });

        card.appendChild(updatesContainer);
        feedContent.appendChild(card);
    });

    // Toggle Empty State / Results
    skeletonLoader.classList.add('hidden');
    if (totalRenderedUpdates === 0) {
        emptyState.classList.remove('hidden');
        feedContent.classList.add('hidden');
    } else {
        emptyState.classList.add('hidden');
        feedContent.classList.remove('hidden');
    }
}

// Open Tweet Composer Modal
function openTweetComposer(release, update) {
    appState.selectedUpdate = { release, update };
    
    // UI Prepopulation
    const normalizedCat = getNormalizedCategory(update.category);
    modalUpdateCategory.textContent = getCategoryLabel(update.category);
    modalUpdateCategory.className = `preview-badge cat-badge-${normalizedCat}`;
    modalUpdateDate.textContent = release.date;
    
    // Escape HTML from snippet to display inside review box
    modalUpdateSnippet.textContent = update.plain_text;
    
    // Construct default tweet text
    // Format: "BigQuery Release ([Date]): [[Category]] [Brief Text] [Link]"
    const categoryTag = `[${getCategoryLabel(update.category)}]`;
    const headerStr = `${categoryTag} BigQuery Update (${release.date}): `;
    
    // X link: append anchor if present, otherwise base link
    const anchorId = release.anchor_id ? `#${release.anchor_id}` : '';
    const shareUrl = `https://docs.cloud.google.com/bigquery/docs/release-notes${anchorId}`;
    
    // Max characters = 280. Max space for text = 280 - (header length) - (url length + spaces)
    // URL length counts as 23 characters on Twitter/X for https links
    const twitterUrlLength = 23;
    const reservedLength = headerStr.length + twitterUrlLength + 4; // 4 characters for spaces & ellipsis
    const maxContentLength = 280 - reservedLength;
    
    let contentText = update.plain_text;
    if (contentText.length > maxContentLength) {
        contentText = contentText.slice(0, maxContentLength - 3) + '...';
    }
    
    const defaultTweet = `${headerStr}${contentText} ${shareUrl}`;
    tweetTextarea.value = defaultTweet;
    
    // Update live counter
    updateTweetCounter();
    
    // Show Modal
    tweetModal.classList.add('show');
    tweetTextarea.focus();
}

// Close Tweet Composer Modal
function closeTweetComposer() {
    tweetModal.classList.remove('show');
    appState.selectedUpdate = null;
    
    // Remove highlight in list
    document.querySelectorAll('.update-item').forEach(el => el.classList.remove('selected'));
}

// Live character counter and limit progress bar
function updateTweetCounter() {
    const text = tweetTextarea.value;
    
    // Count URLs as 23 characters for Twitter/X count validation
    // Find URL matches in text
    const urlRegex = /https?:\/\/[^\s]+/g;
    let computedLength = text.length;
    
    const urls = text.match(urlRegex) || [];
    urls.forEach(url => {
        // Deduct actual length and add 23
        computedLength = computedLength - url.length + 23;
    });

    charCounter.textContent = `${computedLength} / 280`;
    
    // Color/State classes
    const percent = Math.min((computedLength / 280) * 100, 100);
    tweetLimitBar.style.width = `${percent}%`;
    
    // Style adjustments
    charCounter.classList.remove('warning', 'danger');
    tweetLimitBar.classList.remove('warning', 'danger');
    
    if (computedLength > 280) {
        charCounter.classList.add('danger');
        tweetLimitBar.classList.add('danger');
        modalTweetBtn.disabled = true;
    } else if (computedLength > 250) {
        charCounter.classList.add('warning');
        tweetLimitBar.classList.add('warning');
        modalTweetBtn.disabled = false;
    } else {
        modalTweetBtn.disabled = false;
    }
}

// Submit/Open Tweet intent
function postToX() {
    const text = tweetTextarea.value;
    if (text.length === 0) return;
    
    const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
    
    closeTweetComposer();
    showToast('Redirected to Twitter / X!', 'success');
}

// Debounce helper for search input
function debounce(func, delay) {
    let timeoutId;
    return function (...args) {
        if (timeoutId) {
            clearTimeout(timeoutId);
        }
        timeoutId = setTimeout(() => {
            func.apply(this, args);
        }, delay);
    };
}

// Set up Event Listeners
function initEventListeners() {
    // Refresh & Retry
    refreshBtn.addEventListener('click', () => fetchReleases(true));
    retryBtn.addEventListener('click', () => fetchReleases(true));
    
    // Search
    searchInput.addEventListener('input', debounce((e) => {
        appState.searchQuery = e.target.value;
        if (appState.searchQuery) {
            clearSearchBtn.style.display = 'block';
        } else {
            clearSearchBtn.style.display = 'none';
        }
        renderFeed();
    }, 250));
    
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        appState.searchQuery = '';
        clearSearchBtn.style.display = 'none';
        renderFeed();
        searchInput.focus();
    });
    
    // Reset Filters
    resetFiltersBtn.addEventListener('click', () => {
        searchInput.value = '';
        appState.searchQuery = '';
        clearSearchBtn.style.display = 'none';
        
        // Reset category badges
        document.querySelectorAll('.filter-badge').forEach(el => el.classList.remove('active'));
        document.querySelector('.filter-badge[data-category="all"]').classList.add('active');
        appState.activeCategory = 'all';
        
        renderFeed();
    });

    // Category Filter Badges
    filterBadgesContainer.addEventListener('click', (e) => {
        const badge = e.target.closest('.filter-badge');
        if (!badge) return;
        
        document.querySelectorAll('.filter-badge').forEach(el => el.classList.remove('active'));
        badge.classList.add('active');
        
        appState.activeCategory = badge.dataset.category;
        renderFeed();
    });

    // Tweet Modal controls
    closeModalBtn.addEventListener('click', closeTweetComposer);
    
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeTweetComposer();
        }
    });

    tweetTextarea.addEventListener('input', updateTweetCounter);
    
    modalTweetBtn.addEventListener('click', postToX);

    // Escape key closes modal
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && tweetModal.classList.contains('show')) {
            closeTweetComposer();
        }
    });
}

// App Initialization
document.addEventListener('DOMContentLoaded', () => {
    initEventListeners();
    fetchReleases(false); // Initial load (loads cache if fresh, otherwise fetches)
});
