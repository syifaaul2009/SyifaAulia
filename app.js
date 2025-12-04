// app.js - FINAL REVISI FULL
const express = require('express');
const expressLayouts = require('express-ejs-layouts');
const { body, validationResult, check } = require('express-validator');
const methodOverride = require('method-override');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const flash = require('connect-flash');
// const bcrypt = require('bcryptjs'); // TIDAK DIGUNAKAN KARENA LOGIN MENGGUNAKAN PASSWORD PLAINTEXT

// Koneksi database
require('./utils/db');

// Model
const Siswa = require('./model/siswa');
const User = require('./model/user'); // Pastikan model User sudah ada

const app = express();
const port = 3000;

// ================= MIDDLEWARE =================
app.use(methodOverride('_method'));
app.use(express.static('public'));
app.use(express.urlencoded({ extended: true }));

app.set('view engine', 'ejs');
app.set('layout', 'layouts/main-layouts'); // 🔥 FIX LAYOUT PATH (PLURAL)
app.use(expressLayouts);

app.use(cookieParser('secretKey123')); // secretKey harus sama
app.use(session({
    secret: 'secretKey123',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 } // 1 jam
}));
app.use(flash());


// ================= AUTHENTICATION MIDDLEWARE =================

const isAuthenticated = (req, res, next) => {
    // Jika user tidak ada di session, kembalikan ke login
    if (!req.session.user) {
        req.flash('msg', 'Anda harus login terlebih dahulu!');
        return res.redirect('/login');
    }
    next();
};


// ================= LOGIN =================
app.get('/login', (req, res) => {
    res.render('login', {
        title: 'Login Admin',
        layout: 'layouts/main-layouts',
        msg: req.flash('msg')
    });
});

app.post('/login', async (req, res) => {
    const { username, password } = req.body;

    const user = await User.findOne({ username });

    if (!user) {
        req.flash('msg', 'Username atau password salah!');
        return res.redirect('/login');
    }
    
    // 🔥 PERBAIKAN KRITIS UNTUK LOGIN: Membandingkan password secara langsung (plaintext)
    const passwordMatch = (password === user.password);

    if (!passwordMatch) {
        req.flash('msg', 'Username atau password salah!');
        return res.redirect('/login');
    }

    req.session.user = { id: user._id, username: user.username };
    req.flash('msg', `Selamat datang kembali, ${user.username}!`);
    res.redirect('/');
});

// ================= LOGOUT =================
app.get('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            console.error(err);
        }
        res.redirect('/login');
    });
});


// ================= HOME =================
// DILINDUNGI: Hanya bisa diakses setelah login
app.get('/', isAuthenticated, (req, res) => {
    res.render('index', {
        title: 'Halaman Home',
        username: req.session.user.username,
        layout: 'layouts/main-layouts',
        msg: req.flash('msg') // Ambil flash msg dari login/logout
    });
});


// ================= LIST SISWA (READ ALL) =================
// DILINDUNGI: Hanya bisa diakses setelah login
app.get('/siswa', isAuthenticated, async (req, res) => {
    const siswas = await Siswa.find();

    res.render('siswa', {
        title: 'Halaman Data Siswa',
        layout: 'layouts/main-layouts',
        siswas,
        msg: req.flash('msg'), // Mengambil pesan dari CRUD
    });
});

// ================= FORM TAMBAH SISWA =================
// DILINDUNGI: Hanya bisa diakses setelah login
app.get('/siswa/add', isAuthenticated, (req, res) => {
    res.render('add-siswa', {
        title: 'Form Tambah Data Siswa',
        layout: 'layouts/main-layouts',
        errors: req.flash('errors') || [], // Ambil errors dari flash
        old: req.flash('old')[0] || {} // Ambil old data dari flash
    });
});

// ================= PROSES TAMBAH SISWA (CREATE) =================
app.post('/siswa',
    // 1. Validasi Duplikat & Panjang NISN
    check('nisn').isLength({ min: 10, max: 10 }).withMessage('NISN harus 10 digit angka.')
    .custom(async (value) => {
        const duplikat = await Siswa.findOne({ nisn: value });
        if (duplikat) {
            throw new Error('NISN sudah terdaftar / duplikat.');
        }
        return true;
    }),
    // 2. Validasi Duplikat & Panjang NIK
    check('nik').isLength({ min: 16, max: 16 }).withMessage('NIK harus 16 digit angka.')
    .custom(async (value) => {
        const duplikat = await Siswa.findOne({ nik: value });
        if (duplikat) {
            throw new Error('NIK sudah terdaftar / duplikat.');
        }
        return true;
    }),
    // 3. Validasi Panjang No KK
    check('nokk').isLength({ min: 16, max: 16 }).withMessage('No KK harus 16 digit angka.'),
    
    // Validasi field wajib lainnya (Revisi: TTL, Tgl Masuk, dll)
    body('nama').notEmpty().withMessage('Nama wajib diisi.'),
    body('jk').notEmpty().withMessage('Jenis Kelamin wajib diisi.'),
    body('ttl').notEmpty().withMessage('Tempat Lahir wajib diisi.'), // ttl
    body('tingkat').notEmpty().withMessage('Tingkat Kelas wajib diisi.'),
    body('rombel').notEmpty().withMessage('Rombel wajib diisi.'),
    body('terdaftar').notEmpty().withMessage('Status Terdaftar wajib diisi.'),
    body('tgl_masuk').isDate().withMessage('Tanggal Masuk harus berupa tanggal yang valid.')
    .custom((value) => {
        const inputDate = new Date(value);
        const today = new Date();
        today.setHours(0, 0, 0, 0); 
        inputDate.setHours(0, 0, 0, 0);
        if (inputDate > today) {
            throw new Error('Tanggal Masuk dibatasi maksimal tanggal saat ini.');
        }
        return true;
    }),

    isAuthenticated,
    async (req, res) => {
        const errors = validationResult(req);

        if (!errors.isEmpty()) {
            req.flash('errors', errors.array());
            req.flash('old', req.body);
            return res.redirect('/siswa/add');
        }

        try {
            await Siswa.create(req.body);
            req.flash('msg', 'Data siswa berhasil ditambahkan!');
            res.redirect('/siswa');
        } catch (err) {
            console.error(err);
            req.flash('msg', 'Terjadi kesalahan saat menambahkan data!');
            res.redirect('/siswa');
        }
    }
);

// ================= FORM EDIT SISWA =================
// DILINDUNGI: Hanya bisa diakses setelah login
app.get('/siswa/edit/:nisn', isAuthenticated, async (req, res) => {
    const siswa = await Siswa.findOne({ nisn: req.params.nisn });

    if (!siswa) {
        req.flash('msg', 'Data siswa tidak ditemukan!');
        return res.redirect('/siswa');
    }

    res.render('edit-siswa', {
        title: 'Form Ubah Data Siswa',
        layout: 'layouts/main-layouts',
        siswa,
        errors: req.flash('errors') || [],  
        old: req.flash('old')[0] || {} 
    });
});

// ================= PROSES UPDATE SISWA (UPDATE) =================
app.put('/siswa', 
    // Validasi field yang bisa diubah
    body('tingkat').notEmpty().withMessage('Tingkat Kelas wajib diisi.'),
    body('rombel').notEmpty().withMessage('Rombel wajib diisi.'),
    body('terdaftar').notEmpty().withMessage('Status Terdaftar wajib diisi.'),
    body('tgl_masuk').isDate().withMessage('Tanggal Masuk harus berupa tanggal yang valid.')
    .custom((value) => {
        const inputDate = new Date(value);
        const today = new Date();
        today.setHours(0, 0, 0, 0); 
        inputDate.setHours(0, 0, 0, 0);
        if (inputDate > today) {
            throw new Error('Tanggal Masuk dibatasi maksimal tanggal saat ini.');
        }
        return true;
    }),

    isAuthenticated,
    async (req, res) => {
        const errors = validationResult(req);
        const nisn = req.body.nisn; // Ambil NISN untuk redirect jika error

        if (!errors.isEmpty()) {
            req.flash('errors', errors.array());
            req.flash('old', req.body);
            return res.redirect(`/siswa/edit/${nisn}`);
        }
        
        // Hanya update field yang boleh diubah (Tingkat, Rombel, Tgl Masuk, Terdaftar)
const updatedFields = {
   nama: req.body.nama,
   jk: req.body.jk,
   nokk: req.body.nokk,
   ttl: req.body.ttl,
   tingkat: req.body.tingkat,
   rombel: req.body.rombel,
   tgl_masuk: req.body.tgl_masuk,
   terdaftar: req.body.terdaftar,
};

        try {
            const result = await Siswa.updateOne(
                { nisn: nisn },
                { $set: updatedFields }
            );

            if (result.matchedCount === 0) {
                req.flash('msg', 'Data siswa tidak ditemukan!');
                return res.redirect('/siswa');
            }

            req.flash('msg', 'Data siswa berhasil diubah!');
            res.redirect('/siswa');
        } catch (err) {
            console.error(err);
            req.flash('msg', 'Terjadi kesalahan saat mengubah data!');
            res.redirect(`/siswa/edit/${nisn}`);
        }
    }
);

// ================= DETAIL SISWA (READ DETAIL) =================
app.get('/siswa/:nisn', isAuthenticated, async (req, res) => {
    const siswa = await Siswa.findOne({ nisn: req.params.nisn });

    if (!siswa) {
        req.flash('msg', 'Data siswa tidak ditemukan!');
        return res.redirect('/siswa');
    }

    res.render('detail', { 
        title: 'Detail Data Siswa',
        layout: 'layouts/main-layouts',
        siswa
    });
});

// ================= HAPUS SISWA (DELETE) =================
app.post('/siswa/delete', isAuthenticated, async (req, res) => {
    try {
        const result = await Siswa.deleteOne({ nisn: req.body.nisn });
        
        if (result.deletedCount === 0) {
             req.flash('msg', 'Data siswa tidak ditemukan!');
        } else {
             req.flash('msg', 'Data siswa berhasil dihapus!');
        }
       
        res.redirect('/siswa');
    } catch (err) {
        console.error(err);
        req.flash('msg', 'Terjadi kesalahan saat menghapus data!');
        res.redirect('/siswa');
    }
});

// ================= RUN SERVER =================
app.listen(port, () => {
    console.log(`App Siswa berjalan di http://localhost:${port}`);
});