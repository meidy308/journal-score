let scimagoData = [];
let sintaData = [];

// DOM Elements
const scimagoInput = document.getElementById('scimago-file');
const sintaInput = document.getElementById('sinta-file');
const scimagoStatus = document.getElementById('scimago-status');
const sintaStatus = document.getElementById('sinta-status');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search');
const resultsContainer = document.getElementById('results-container');
const emptyState = document.getElementById('empty-state');

// State
let isScimagoLoaded = false;
let isSintaLoaded = false;

// Initialize
function init() {
    scimagoInput.addEventListener('change', (e) => handleFileUpload(e, 'scimago'));
    sintaInput.addEventListener('change', (e) => handleFileUpload(e, 'sinta'));
    
    searchInput.addEventListener('input', debounce((e) => {
        const query = e.target.value.trim();
        if (query.length > 0) {
            clearSearchBtn.classList.remove('hidden');
        } else {
            clearSearchBtn.classList.add('hidden');
        }
        performSearch(query);
    }, 300));

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        clearSearchBtn.classList.add('hidden');
        performSearch('');
    });
}

function updateStatus(type, message, isSuccess) {
    const statusEl = type === 'scimago' ? scimagoStatus : sintaStatus;
    const indicator = statusEl.querySelector('.status-indicator');
    const text = statusEl.querySelector('.status-text');
    
    text.textContent = message;
    if (isSuccess) {
        indicator.classList.remove('red');
        indicator.classList.add('green');
    } else {
        indicator.classList.remove('green');
        indicator.classList.add('red');
    }

    if (isScimagoLoaded || isSintaLoaded) {
        searchInput.disabled = false;
    }
}

function handleFileUpload(event, type) {
    const file = event.target.files[0];
    if (!file) return;

    updateStatus(type, 'Memuat data...', false);

    Papa.parse(file, {
        header: true,
        dynamicTyping: false,
        skipEmptyLines: true,
        delimiter: type === 'scimago' ? ';' : '', // SCImago uses semicolon by default
        complete: function(results) {
            if (type === 'scimago') {
                scimagoData = processScimagoData(results.data);
                isScimagoLoaded = true;
                updateStatus('scimago', `Berhasil memuat ${scimagoData.length.toLocaleString()} jurnal SCImago.`, true);
            } else if (type === 'sinta') {
                sintaData = processSintaData(results.data);
                isSintaLoaded = true;
                updateStatus('sinta', `Berhasil memuat ${sintaData.length.toLocaleString()} jurnal SINTA.`, true);
            }
            
            // Re-trigger search if there's text
            if (searchInput.value.trim()) {
                performSearch(searchInput.value.trim());
            }
        },
        error: function(err) {
            updateStatus(type, 'Error membaca file CSV.', false);
            console.error(err);
        }
    });
}

function processScimagoData(data) {
    if (data.length === 0) return [];
    
    // Check if auto-detect failed and everything is in one key
    const keys = Object.keys(data[0]);
    let titleKey = 'Title';
    let pubKey = 'Publisher';
    let qKey = 'SJR Best Quartile';
    let countryKey = 'Country';
    let issnKey = 'Issn';
    
    // Find keys case-insensitively just in case
    keys.forEach(k => {
        const lowerK = String(k).toLowerCase();
        if (lowerK === 'title') titleKey = k;
        if (lowerK === 'publisher') pubKey = k;
        if (lowerK === 'sjr best quartile' || lowerK === 'quartile') qKey = k;
        if (lowerK === 'country') countryKey = k;
        if (lowerK === 'issn') issnKey = k;
    });

    return data.map(row => {
        return {
            title: String(row[titleKey] || '').trim(),
            publisher: String(row[pubKey] || 'Unknown').trim(),
            quartile: String(row[qKey] || '-').trim(),
            country: String(row[countryKey] || '').trim(),
            issn: String(row[issnKey] || '').trim()
        };
    }).filter(row => row.title !== '');
}

function processSintaData(data) {
    // SINTA format might vary, let's try to guess columns
    if (data.length === 0) return [];
    const keys = Object.keys(data[0]);
    
    // Guess title column
    const titleKey = keys.find(k => String(k).toLowerCase().includes('title') || String(k).toLowerCase().includes('nama') || String(k).toLowerCase().includes('journal') || String(k).toLowerCase().includes('jurnal')) || keys[0];
    // Guess rank column
    const rankKey = keys.find(k => String(k).toLowerCase().includes('sinta') || String(k).toLowerCase().includes('rank') || String(k).toLowerCase().includes('peringkat') || String(k).toLowerCase().includes('score')) || keys[1];
    
    return data.map(row => {
        return {
            title: String(row[titleKey] || '').trim(),
            rank: String(row[rankKey] || '-').trim(),
        };
    }).filter(row => row.title !== '');
}

function performSearch(query) {
    resultsContainer.innerHTML = '';
    
    if (!query) {
        emptyState.style.display = 'block';
        return;
    }
    
    emptyState.style.display = 'none';
    const lowerQuery = query.toLowerCase();
    
    // Search Scimago
    const scimagoResults = scimagoData.filter(item => 
        String(item.title).toLowerCase().includes(lowerQuery) || 
        String(item.issn).toLowerCase().includes(lowerQuery)
    ).slice(0, 50); // Limit to 50

    // Search Sinta
    const sintaResults = sintaData.filter(item => 
        String(item.title).toLowerCase().includes(lowerQuery)
    ).slice(0, 50);

    // Merge results based on title (simple merging)
    const mergedResults = new Map();

    scimagoResults.forEach(item => {
        mergedResults.set(item.title.toLowerCase(), {
            title: item.title,
            publisher: item.publisher,
            country: item.country,
            quartile: item.quartile,
            sinta: null
        });
    });

    sintaResults.forEach(item => {
        const titleKey = item.title.toLowerCase();
        if (mergedResults.has(titleKey)) {
            mergedResults.get(titleKey).sinta = item.rank;
        } else {
            mergedResults.set(titleKey, {
                title: item.title,
                publisher: 'SINTA Index',
                country: 'Indonesia',
                quartile: null,
                sinta: item.rank
            });
        }
    });

    const finalResults = Array.from(mergedResults.values());

    if (finalResults.length === 0) {
        resultsContainer.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 3rem; color: var(--text-secondary);">
                <i class="fa-regular fa-face-frown" style="font-size: 3rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                <h3>Tidak ada jurnal yang cocok dengan pencarian '${query}'</h3>
            </div>
        `;
        return;
    }

    finalResults.forEach(res => {
        const card = document.createElement('div');
        card.className = 'result-card';
        
        let qBadgeClass = 'badge-none';
        if (res.quartile === 'Q1') qBadgeClass = 'badge-q1';
        else if (res.quartile === 'Q2') qBadgeClass = 'badge-q2';
        else if (res.quartile === 'Q3') qBadgeClass = 'badge-q3';
        else if (res.quartile === 'Q4') qBadgeClass = 'badge-q4';

        const qBadge = res.quartile && res.quartile !== '-' 
            ? `<span class="badge ${qBadgeClass}"><i class="fa-solid fa-ranking-star"></i> SCImago ${res.quartile}</span>` 
            : '';
            
        // format sinta string to handle cases where it might just be a number like "2" instead of "SINTA 2"
        let sintaStr = res.sinta;
        if(sintaStr && sintaStr !== '-' && !String(sintaStr).toLowerCase().includes('sinta')) {
            sintaStr = `SINTA ${sintaStr}`;
        }

        const sBadge = res.sinta && res.sinta !== '-'
            ? `<span class="badge badge-sinta"><i class="fa-solid fa-award"></i> ${sintaStr}</span>`
            : '';

        card.innerHTML = `
            <div>
                <h3 class="journal-title">${res.title}</h3>
                <p class="journal-publisher"><i class="fa-regular fa-building"></i> ${res.publisher} ${res.country ? `• ${res.country}` : ''}</p>
            </div>
            <div class="badges">
                ${qBadge}
                ${sBadge}
            </div>
        `;
        resultsContainer.appendChild(card);
    });
}

// Utils
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

document.addEventListener('DOMContentLoaded', init);
