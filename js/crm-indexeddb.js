let db;

// Abrir base de datos IndexedDB y crear object store si es necesario
const request = indexedDB.open("CRM_Database", 1);

request.onerror = function(event) {
    console.error("Error abriendo IndexedDB", event);
};

request.onsuccess = function(event) {
    db = event.target.result;
    fetchClients(); // Cargar clientes almacenados
};

request.onupgradeneeded = function(event) {
    db = event.target.result;
    if(!db.objectStoreNames.contains('clients')) {
        const objectStore = db.createObjectStore('clients', { keyPath: 'id', autoIncrement: true });
        objectStore.createIndex('name', 'name', { unique: false });
        objectStore.createIndex('email', 'email', { unique: true });
        objectStore.createIndex('phone', 'phone', { unique: false });
    }
};

// --- VALIDACIONES ---
const form = document.getElementById('client-form');
const addBtn = document.getElementById('add-btn');
const inputs = form.querySelectorAll('input');

const patterns = {
    name: /^[A-Za-zÁÉÍÓÚáéíóúÑñ\s]{3,40}$/,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    phone: /^[0-9]{3}-[0-9]{3}-[0-9]{4}$/
};

// Objeto para llevar el estado de validez de cada campo
const validationStatus = {
    name: false,
    email: false,
    phone: false
};

// Función de validación con expresión regular y manejo de clases visuales
function validate(field) {
    if (patterns[field.id].test(field.value)) {
        field.classList.remove('invalid');
        field.classList.add('valid');
        validationStatus[field.id] = true;
    } else {
        field.classList.remove('valid');
        field.classList.add('invalid');
        validationStatus[field.id] = false;
    }
    // Llama a la función que actualiza el estado del botón
    toggleAddButton();
}

// Función para habilitar/deshabilitar el botón de agregar
function toggleAddButton() {
    const allValid = Object.values(validationStatus).every(status => status === true);
    addBtn.disabled = !allValid;
}

// Implementación del evento 'onblur' para la validación
inputs.forEach(input => {
    input.addEventListener('blur', e => {
        validate(e.target);
    });
});

// Implementación del evento 'input' para la validación en tiempo real (opcional, pero mejor UX)
inputs.forEach(input => {
    input.addEventListener('input', e => {
        // Validación en input solo si ya hubo un blur previo o si no está vacío
        if (e.target.value.length > 0) {
            validate(e.target);
        } else {
            e.target.classList.remove('valid', 'invalid');
            validationStatus[e.target.id] = false;
            toggleAddButton();
        }
    });
});


// --- AGREGAR CLIENTE ---
form.addEventListener('submit', e => {
    e.preventDefault();

    // Si el botón está deshabilitado, se evita la ejecución
    if (addBtn.disabled) return;

    // Capturar datos del formulario
    const newClient = {
        name: document.getElementById('name').value,
        email: document.getElementById('email').value,
        phone: document.getElementById('phone').value
    };

    const transaction = db.transaction(['clients'], 'readwrite');
    const objectStore = transaction.objectStore('clients');

    // Comprobar si es un cliente a editar (si existe un ID oculto en el formulario)
    const clientIdInput = document.getElementById('client-id');
    const clientId = clientIdInput ? parseInt(clientIdInput.value) : null;

    if (clientId) {
        // Modo Edición: Se añade la clave primaria para actualizar
        newClient.id = clientId;
        const requestUpdate = objectStore.put(newClient);

        requestUpdate.onsuccess = () => {
            console.log("Cliente actualizado correctamente");
            form.reset();
            resetFormForAdd(); // Volver el formulario a modo 'Agregar'
            fetchClients();
        };

        requestUpdate.onerror = (e) => {
            // Manejar error de índice único (ej. email ya existe)
            if (e.target.error.name === 'ConstraintError') {
                alert('ERROR: El email ya está registrado para otro cliente.');
            } else {
                console.error("Error al actualizar cliente", e.target.error);
            }
        };

    } else {
        // Modo Agregar: Se añade un nuevo cliente
        const requestAdd = objectStore.add(newClient);

        requestAdd.onsuccess = () => {
            console.log("Cliente agregado correctamente");
            form.reset();
            // Limpiar clases de validación y estado
            inputs.forEach(input => {
                input.classList.remove('valid', 'invalid');
                validationStatus[input.id] = false;
            });
            toggleAddButton(); // Deshabilitar botón
            fetchClients(); // Recargar la lista
        };

        requestAdd.onerror = (e) => {
            // Manejar error de índice único (ej. email ya existe)
            if (e.target.error.name === 'ConstraintError') {
                alert('ERROR: El email ya está registrado.');
            } else {
                console.error("Error al agregar cliente", e.target.error);
            }
        };
    }
});

// --- LISTADO DINÁMICO ---
function fetchClients() {
    const list = document.getElementById('client-list');
    list.innerHTML = ''; // Limpiar lista anterior

    if (!db) return;

    const transaction = db.transaction(['clients'], 'readonly');
    const objectStore = transaction.objectStore('clients');
    const requestCursor = objectStore.openCursor();

    requestCursor.onsuccess = function(event) {
        const cursor = event.target.result;

        if (cursor) {
            const client = cursor.value;

            const listItem = document.createElement('li');
            listItem.innerHTML = `
                <span>
                    <strong>${client.name}</strong> (${client.email}) - Tel: ${client.phone}
                </span>
                <div class="actions">
                    <button onclick="editClient(${client.id})">Editar</button>
                    <button onclick="deleteClient(${client.id})">Eliminar</button>
                </div>
            `;
            list.appendChild(listItem);
            cursor.continue(); // Mover al siguiente registro
        }
    };

    requestCursor.onerror = function(event) {
        console.error("Error leyendo clientes", event);
    };
}

// --- EDITAR CLIENTE ---
window.editClient = function(id) {
    if (!db) return;

    const transaction = db.transaction(['clients'], 'readonly');
    const objectStore = transaction.objectStore('clients');
    const requestGet = objectStore.get(id);

    requestGet.onsuccess = function(event) {
        const client = event.target.result;

        if (client) {
            // Llenar el formulario con los datos del cliente
            document.getElementById('name').value = client.name;
            document.getElementById('email').value = client.email;
            document.getElementById('phone').value = client.phone;

            // Añadir un campo oculto con el ID para saber que es una edición
            let clientIdInput = document.getElementById('client-id');
            if (!clientIdInput) {
                clientIdInput = document.createElement('input');
                clientIdInput.type = 'hidden';
                clientIdInput.id = 'client-id';
                form.appendChild(clientIdInput);
            }
            clientIdInput.value = client.id;

            // Cambiar texto del botón
            addBtn.textContent = 'Guardar Cambios';
            // Validar campos y habilitar botón para edición
            inputs.forEach(input => {
                validate(input);
            });
        }
    };

    requestGet.onerror = function(event) {
        console.error("Error obteniendo cliente para edición", event);
    };
};

// Función auxiliar para volver a modo 'Agregar'
function resetFormForAdd() {
    const clientIdInput = document.getElementById('client-id');
    if (clientIdInput) {
        clientIdInput.remove();
    }
    addBtn.textContent = 'Agregar Cliente';
    addBtn.disabled = true;

    // Resetear clases de validación y estado
    inputs.forEach(input => {
        input.classList.remove('valid', 'invalid');
        validationStatus[input.id] = false;
    });
}

// --- ELIMINAR CLIENTE ---
window.deleteClient = function(id) {
    if (!db) return;

    if (confirm("¿Estás seguro de que quieres eliminar este cliente?")) {
        const transaction = db.transaction(['clients'], 'readwrite');
        const objectStore = transaction.objectStore('clients');
        const requestDelete = objectStore.delete(id);

        requestDelete.onsuccess = function() {
            console.log("Cliente eliminado correctamente");
            fetchClients(); // Recargar la lista
        };

        requestDelete.onerror = function(event) {
            console.error("Error al eliminar cliente", event);
        };
    }
};