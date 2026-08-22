// BoliFlow POS — Products Catalog (Migrated)
// Uses BoliDesign System components.

import { store } from '../store.js';
import { formatCurrency } from '../utils/formatters.js';
import { bus, EVENTS } from '../../src/core/events.js';
import { BoliButton } from '../../src/ui/button.js';
import { BoliTable, BoliTableRow } from '../../src/ui/table.js';
import { BoliInput, BoliSelect, BoliTextarea } from '../../src/ui/input.js';
import { BoliBadge } from '../../src/ui/badge.js';
import { openBoliModal, openBoliModalWithFooter, closeBoliModal } from '../../src/ui/modal.js';
import { api } from '../api-client.js';

const PRESET_IMAGES = [
  'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1530610476181-d83430b64dcd?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1623334044303-241021148842?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1562376552-0d160a2f238d?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1485808191679-5f86510681a2?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=600&q=80',
  'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80'
];

export function renderProductsComponent(container) {
  const products = store.products;
  const categories = store.categories;
  const symbol = store.settings.currencySymbol || '$';

  const columns = [
    { key: 'product', label: 'Product' },
    { key: 'category', label: 'Category' },
    { key: 'price', label: 'Price / Unit' },
    { key: 'status', label: 'Status' },
    { key: 'actions', label: 'Actions', align: 'right' }
  ];

  const renderRow = (product) => {
    const category = categories.find(c => c.id === product.categoryId) || { name: 'Uncategorized' };
    return BoliTableRow({
      cells: [
        { html: `
          <div class="flex items-center gap-3">
            <img src="${product.image}" alt="${product.name}" class="w-12 h-12 rounded-xl object-cover border border-slate-200"
              onerror="this.src='${PRESET_IMAGES[0]}'" />
            <div>
              <div class="font-bold text-slate-900 text-sm">${product.name}</div>
              <div class="text-xs text-slate-400 max-w-xs truncate">${product.description || 'No description'}</div>
            </div>
          </div>
        `},
        { html: `<span class="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">${category.name}</span>` },
        { html: `
          <span class="font-extrabold text-orange-600 text-sm">${formatCurrency(product.price, symbol)}</span>
          <span class="text-[11px] text-slate-400 font-normal">/ ${product.unit || '1 pc'}</span>
        `},
        { html: BoliBadge({ 
          label: product.active ? 'Active' : 'Inactive', 
          variant: product.active ? 'success' : 'neutral',
          icon: product.active ? '●' : ''
        })},
        { align: 'right', html: `
          <div class="flex items-center justify-end gap-2">
            <button data-edit-product-id="${product.id}" class="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition">Edit</button>
            <button data-delete-product-id="${product.id}" class="px-3 py-1.5 rounded-xl border border-red-200 bg-red-50/50 hover:bg-red-100 text-red-600 text-xs font-semibold transition">Delete</button>
          </div>
        `}
      ]
    });
  };

  container.innerHTML = `
    <div class="p-8 flex-1 overflow-y-auto bg-slate-50/50">
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Products Catalog</h1>
          <p class="text-slate-400 text-sm mt-0.5">Manage menu items, prices, and descriptions</p>
        </div>
        ${BoliButton({ id: 'add-product-btn', label: 'Add New Product', variant: 'primary', icon: '+' })}
      </div>

      ${BoliTable({ 
        id: 'products-table',
        columns, 
        rows: products, 
        renderRow,
        emptyMessage: 'No products yet. Add your first product!',
        emptyIcon: '📦'
      })}
    </div>
  `;

  document.getElementById('add-product-btn')?.addEventListener('click', () => {
    openProductModal();
  });

  container.querySelectorAll('[data-edit-product-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const productId = btn.getAttribute('data-edit-product-id');
      const product = store.products.find(p => p.id === productId);
      if (product) openProductModal(product);
    });
  });

  container.querySelectorAll('[data-delete-product-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const productId = btn.getAttribute('data-delete-product-id');
      if (confirm('Are you sure you want to delete this product?')) {
        store.deleteProduct(productId);
        bus.emit(EVENTS.PRODUCT_DELETED, { productId });
        renderProductsComponent(container);
      }
    });
  });
}

function openProductModal(productToEdit = null) {
  const categories = store.categories;
  const isEditing = !!productToEdit;

  async function handleImageUpload(file) {
    const placeholder = document.getElementById('prod-img-upload-placeholder');
    const preview = document.getElementById('prod-img-upload-preview');
    const progress = document.getElementById('prod-img-upload-progress');
    const previewImg = document.getElementById('prod-img-preview-img');
    const previewName = document.getElementById('prod-img-preview-name');

    placeholder?.classList.add('hidden');
    progress?.classList.remove('hidden');

    try {
      const result = await api.uploadImage(file);
      selectedImage = result.url;
      document.getElementById('prod-img-input').value = result.url;

      progress?.classList.add('hidden');
      preview?.classList.remove('hidden');
      if (previewImg) previewImg.src = result.url;
      if (previewName) previewName.textContent = file.name;
    } catch (err) {
      console.error('[Product] Upload failed:', err);
      progress?.classList.add('hidden');
      placeholder?.classList.remove('hidden');
      alert('Image upload failed. You can paste a URL instead.');
    }
  }
  let selectedImage = productToEdit ? productToEdit.image : PRESET_IMAGES[0];

  const categoryOptions = categories.map(c => ({ value: c.id, label: c.name }));

  const content = `
    <form id="product-form" class="space-y-4">
      ${BoliInput({ id: 'prod-name-input', label: 'Product Name', placeholder: 'e.g. Chocolate Croissant', value: productToEdit?.name || '', required: true })}
      
      <div class="grid grid-cols-2 gap-3">
        ${BoliSelect({ id: 'prod-category-select', label: 'Category', options: categoryOptions, selectedValue: productToEdit?.categoryId || '' })}
        ${BoliInput({ id: 'prod-price-input', label: 'Price', type: 'number', placeholder: '12.98', value: productToEdit?.price || '' })}
      </div>

      <div class="grid grid-cols-2 gap-3">
        ${BoliInput({ id: 'prod-sku-input', label: 'SKU', placeholder: 'e.g. ESP-001', value: productToEdit?.sku || '' })}
        ${BoliInput({ id: 'prod-unit-input', label: 'Unit / Serving', placeholder: 'e.g. 3 pcs, 1 cup', value: productToEdit?.unit || '1 pc' })}
      </div>

      <div class="flex items-center">
        <label class="flex items-center gap-2 cursor-pointer select-none">
          <input id="prod-signature-checkbox" type="checkbox" ${productToEdit?.isSignature ? 'checked' : ''} class="w-5 h-5 rounded text-orange-500 focus:ring-orange-500" />
          <span class="text-xs font-bold text-slate-700">✨ Signature Item</span>
        </label>
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase mb-2">Modifier Groups</label>
        <div class="grid grid-cols-2 gap-2">
          ${(store.modifierGroups || []).map(group => {
            const isChecked = (productToEdit?.modifierGroupIds || []).includes(group.id);
            return `
              <label class="flex items-center gap-2 cursor-pointer select-none p-2 rounded-xl border ${isChecked ? 'border-orange-300 bg-orange-50' : 'border-slate-200 bg-white'} hover:bg-slate-50 transition">
                <input type="checkbox" value="${group.id}" ${isChecked ? 'checked' : ''} class="mod-group-checkbox w-4 h-4 rounded text-orange-500 focus:ring-orange-500" />
                <span class="text-xs font-semibold text-slate-700">${group.name}</span>
              </label>
            `;
          }).join('')}
        </div>
      </div>

      ${BoliTextarea({ id: 'prod-desc-input', label: 'Description', placeholder: 'Short description of the food or beverage...', value: productToEdit?.description || '' })}

      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase mb-2">Product Image</label>
        <div id="prod-image-upload-zone" class="relative border-2 border-dashed border-slate-200 hover:border-orange-400 rounded-2xl p-4 text-center cursor-pointer transition mb-3">
          <input type="file" id="prod-img-file-input" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden" />
          <div id="prod-img-upload-placeholder">
            <div class="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto text-xl mb-2">📷</div>
            <p class="text-xs font-semibold text-slate-600">Click to upload or drag & drop</p>
            <p class="text-[10px] text-slate-400 mt-0.5">JPG, PNG, WebP, GIF — max 5MB</p>
          </div>
          <div id="prod-img-upload-preview" class="hidden">
            <img id="prod-img-preview-img" src="" alt="Preview" class="w-20 h-20 rounded-xl object-cover mx-auto border border-slate-200" />
            <p id="prod-img-preview-name" class="text-[10px] text-slate-500 mt-1 truncate max-w-[200px] mx-auto"></p>
            <button id="prod-img-remove-upload" class="mt-1 text-[10px] text-red-500 hover:text-red-700 font-bold">Remove</button>
          </div>
          <div id="prod-img-upload-progress" class="hidden">
            <div class="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
            <p class="text-xs font-semibold text-orange-600">Uploading...</p>
          </div>
        </div>
        <div class="text-center text-[10px] text-slate-400 mb-2">— or enter URL —</div>
        ${BoliInput({ id: 'prod-img-input', label: '', placeholder: 'Paste custom image URL...', value: selectedImage })}
        <div class="grid grid-cols-4 gap-2 mt-2">
          ${PRESET_IMAGES.map(img => `
            <img 
              src="${img}" 
              data-preset-img="${img}"
              class="preset-img-thumb h-14 w-full rounded-xl object-cover cursor-pointer border-2 hover:opacity-90 transition ${img === selectedImage ? 'border-orange-500 ring-2 ring-orange-500/20' : 'border-slate-100'}"
            />
          `).join('')}
        </div>
      </div>
    </form>
  `;

  const footer = `
    <div class="flex gap-3">
      ${BoliButton({ id: 'cancel-prod-modal', label: 'Cancel', variant: 'secondary' })}
      ${BoliButton({ id: 'submit-prod-modal', label: isEditing ? 'Save Changes' : 'Create Product', variant: 'primary', className: 'flex-1' })}
    </div>
  `;

  openBoliModalWithFooter({
    id: 'product-modal',
    title: isEditing ? 'Edit Product' : 'Add New Product',
    content,
    footer,
    size: 'md'
  });

  // Image selection + upload
  setTimeout(() => {
    // Preset image clicks
    document.querySelectorAll('.preset-img-thumb').forEach(imgEl => {
      imgEl.addEventListener('click', () => {
        selectedImage = imgEl.getAttribute('data-preset-img');
        const input = document.getElementById('prod-img-input');
        if (input) input.value = selectedImage;
        document.querySelectorAll('.preset-img-thumb').forEach(el => el.classList.remove('border-orange-500', 'ring-2', 'ring-orange-500/20'));
        imgEl.classList.add('border-orange-500', 'ring-2', 'ring-orange-500/20');
        // Clear upload preview
        document.getElementById('prod-img-upload-preview')?.classList.add('hidden');
        document.getElementById('prod-img-upload-placeholder')?.classList.remove('hidden');
      });
    });

    // File upload zone
    const uploadZone = document.getElementById('prod-image-upload-zone');
    const fileInput = document.getElementById('prod-img-file-input');
    if (uploadZone && fileInput) {
      uploadZone.addEventListener('click', () => fileInput.click());
      uploadZone.addEventListener('dragover', (e) => { e.preventDefault(); uploadZone.classList.add('border-orange-400', 'bg-orange-50/30'); });
      uploadZone.addEventListener('dragleave', () => { uploadZone.classList.remove('border-orange-400', 'bg-orange-50/30'); });
      uploadZone.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadZone.classList.remove('border-orange-400', 'bg-orange-50/30');
        const file = e.dataTransfer?.files?.[0];
        if (file) handleImageUpload(file);
      });
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (file) handleImageUpload(file);
      });
    }

    // Remove uploaded image
    document.getElementById('prod-img-remove-upload')?.addEventListener('click', (e) => {
      e.stopPropagation();
      selectedImage = PRESET_IMAGES[0];
      document.getElementById('prod-img-input').value = selectedImage;
      document.getElementById('prod-img-upload-preview')?.classList.add('hidden');
      document.getElementById('prod-img-upload-placeholder')?.classList.remove('hidden');
      document.getElementById('prod-img-upload-progress')?.classList.add('hidden');
    });

    document.getElementById('cancel-prod-modal')?.addEventListener('click', closeBoliModal);
    document.getElementById('submit-prod-modal')?.addEventListener('click', () => {
      const name = document.getElementById('prod-name-input').value;
      const categoryId = document.getElementById('prod-category-select').value;
      const price = parseFloat(document.getElementById('prod-price-input').value) || 0;
      const sku = document.getElementById('prod-sku-input').value;
      const unit = document.getElementById('prod-unit-input').value;
      const isSignature = document.getElementById('prod-signature-checkbox').checked;
      const description = document.getElementById('prod-desc-input').value;
      const image = document.getElementById('prod-img-input').value || PRESET_IMAGES[0];
      const modifierGroupIds = Array.from(document.querySelectorAll('.mod-group-checkbox:checked')).map(cb => cb.value);

      if (isEditing) {
        store.updateProduct(productToEdit.id, { name, categoryId, price, sku, unit, isSignature, description, image, modifierGroupIds });
        bus.emit(EVENTS.PRODUCT_UPDATED, { productId: productToEdit.id });
      } else {
        store.addProduct({ name, categoryId, price, sku, unit, isSignature, description, image, modifierGroupIds });
        bus.emit(EVENTS.PRODUCT_ADDED, { name });
      }

      closeBoliModal();
      const mainContent = document.getElementById('main-content');
      if (mainContent) renderProductsComponent(mainContent);
    });
  }, 0);
}
