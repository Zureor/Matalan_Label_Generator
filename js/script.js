document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const form = document.getElementById('labelForm');
    const sizeSelector = document.getElementById('sizeSelector');
    const printArea = document.getElementById('printArea');
    const label1 = document.getElementById('label1');
    const label2 = document.getElementById('label2');
    const template = document.getElementById('labelTemplate');
    const downloadBtn = document.getElementById('downloadBtn');

    // Modal Elements
    const instructionBtn = document.getElementById('instructionBtn');
    const instructionModal = document.getElementById('instructionModal');
    const closeModalBtn = document.querySelector('.close-modal');
    const modalOverlay = document.querySelector('.modal-overlay');

    // State
    let currentZoom = 1;

    // Initialize
    updateLabels();

    // Listeners
    form.addEventListener('input', updateLabels);
    sizeSelector.addEventListener('change', updateLayout);
    downloadBtn.addEventListener('click', downloadPDF);

    // Modal Listeners
    if (instructionBtn) {
        instructionBtn.addEventListener('click', () => {
            instructionModal.classList.remove('hidden');
        });
    }

    const closeModal = () => {
        instructionModal.classList.add('hidden');
    };

    if (closeModalBtn) closeModalBtn.addEventListener('click', closeModal);
    if (modalOverlay) modalOverlay.addEventListener('click', closeModal);

    // Zoom
    document.getElementById('zoomIn').onclick = () => setZoom(currentZoom + 0.1);
    document.getElementById('zoomOut').onclick = () => setZoom(currentZoom - 0.1);

    function setZoom(val) {
        currentZoom = Math.max(0.5, Math.min(2, val));
        printArea.style.transform = `scale(${currentZoom})`;
        document.querySelector('.zoom-controls span').textContent = `${Math.round(currentZoom * 100)}%`;
    }

    function updateLayout() {
        const size = sizeSelector.value;
        printArea.setAttribute('data-size', size);

        // Adjust CSS vars or classes if needed
        // The CSS handles [data-size="a5"] vs [data-size="custom"]
    }

    // Initial call to set layout attribute
    updateLayout();

    function updateLabels() {
        // Gather Data
        const data = {
            poNumber: document.getElementById('poNumber').value,
            styleRef: document.getElementById('styleRef').value,
            factoryName: document.getElementById('factoryName').value,
            supplierName: document.getElementById('supplierName').value,
            lineCode: document.getElementById('lineCode').value,
            packId: document.getElementById('packId').value,
            boxQty: document.getElementById('boxQty').value,
            description: document.getElementById('description').value,
            // Division only for logic
            division: document.getElementById('division').value,
        };

        // Render both labels
        renderLabel(label1, data);
        renderLabel(label2, data);
    }

    function renderLabel(container, data) {
        container.innerHTML = '';
        const clone = template.content.cloneNode(true);

        // Populate fields
        Object.keys(data).forEach(key => {
            const el = clone.querySelector(`[data-key="${key}"]`);
            /* Skip internal logic keys if they don't have a matching element */
            if (el && key !== 'cornerBox' && key !== 'division') el.textContent = data[key];
        });

        // Corner Box Logic
        const cornerBox = clone.querySelector('[data-key="cornerBox"]');
        const labelContent = clone.querySelector('.label-content');

        if (cornerBox) {
            // Rules: Only show if "H - Homeware" is selected.
            // Strict condition as per user request: "if select h only then the corner box will show"
            if (data.division && data.division.startsWith('H')) {
                cornerBox.textContent = 'H';
                cornerBox.classList.remove('hidden');
                if (labelContent) labelContent.classList.add('has-corner-box');
            } else {
                cornerBox.classList.add('hidden');
                if (labelContent) labelContent.classList.remove('has-corner-box');
            }
        }

        container.appendChild(clone);

        // Auto-fit Logic
        tryFitText(container);
    }

    function tryFitText(container) {
        const resizableKeys = ['supplierName', 'factoryName', 'description'];
        resizableKeys.forEach(key => {
            const el = container.querySelector(`[data-key="${key}"]`);
            if (el) {
                el.classList.add('line-clamp-2');

                let size = parseInt(window.getComputedStyle(el).fontSize);
                const minSize = 9;

                // Shrink until it fits in the clamp box (scrollHeight will match clientHeight when it fits)
                // We reset any previous inline style to ensure fresh measure? 
                // Wait, el is new, so no style. computed is from CSS.

                while (el.scrollHeight > el.clientHeight && size > minSize) {
                    size--;
                    el.style.fontSize = size + 'px';
                }
            }
        });
    }

    function downloadPDF() {
        // Use html2pdf for "what you see is what you get"
        const element = printArea;
        const sizeValue = sizeSelector.value;
        const isLandscape = sizeValue === 'custom';

        // Filename construction: lineCode_packId_dimension
        // Dimension mapping: a5 -> A5, custom -> Custom
        const lineCode = document.getElementById('lineCode').value || 'Unspecified';
        const packId = document.getElementById('packId').value || 'Unspecified';
        const dimStr = sizeValue === 'a5' ? 'A5' : '25x10cm';

        // Clean filename of illegal chars just in case
        const safeFilename = `${lineCode}_${packId}_${dimStr}.pdf`.replace(/[^a-z0-9_\-\.]/gi, '_');

        // Show loading state
        const originalText = downloadBtn.innerHTML;
        downloadBtn.innerHTML = '<i data-lucide="loader-2" class="spin"></i> Generating...';

        // CLONE STRATEGY: Create a clean copy for PDF generation to avoid screen-specific scaling/responsive issues
        const clone = element.cloneNode(true);

        // Reset transform and ensure exact dimensions on the clone
        clone.style.transform = 'none';
        clone.style.margin = '0';
        clone.style.boxShadow = 'none'; // Remove shadow for print

        // Force the clone into a container that matches simple A4/Custom dimensions context
        const container = document.createElement('div');
        container.style.position = 'absolute';
        container.style.top = '-9999px';
        container.style.left = '-9999px';
        container.style.width = isLandscape ? '297mm' : '210mm';
        container.style.height = isLandscape ? '210mm' : '297mm'; // Strict height
        container.style.overflow = 'hidden'; // Clip any potential overflow
        container.appendChild(clone);
        document.body.appendChild(container);

        // Configure options for A4 exact export
        const opt = {
            margin: 0,
            filename: safeFilename,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: {
                scale: 2,
                useCORS: true,
                scrollY: 0,
                scrollX: 0
            },
            jsPDF: { unit: 'mm', format: 'a4', orientation: isLandscape ? 'landscape' : 'portrait' }
        };

        // Execution chain: Generate -> Get PDF -> Filter Pages -> Save
        html2pdf().set(opt).from(clone).toPdf().get('pdf').then(function (pdf) {
            // Logic to remove extra pages if they were created due to sub-pixel overflow
            const totalPages = pdf.internal.getNumberOfPages();
            if (totalPages > 1) {
                // Delete all pages starting from the last one (backwards) until only 1 remains
                for (let i = totalPages; i > 1; i--) {
                    pdf.deletePage(i);
                }
            }
        }).save().then(() => {
            // Cleanup
            if (document.body.contains(container)) document.body.removeChild(container);

            // Restore UI
            downloadBtn.innerHTML = originalText;
            lucide.createIcons();
        }).catch(err => {
            console.error(err);
            if (document.body.contains(container)) document.body.removeChild(container);
            downloadBtn.innerHTML = originalText;
            lucide.createIcons();
            alert('Error generating PDF');
        });
    }
});
