// Слайдер: авто 3 сек, кнопки, точки
let currentSlide = 0;
let slideTimer;
const slides = document.querySelectorAll('.slider .slide');
const dots = document.querySelectorAll('.slider .dot');

function showSlide(n) {
    if (!slides.length) return;
    currentSlide = (n + slides.length) % slides.length;
    slides.forEach((s, i) => s.classList.toggle('active', i === currentSlide));
    dots.forEach((d, i) => d.classList.toggle('active', i === currentSlide));
}

function nextSlide() { showSlide(currentSlide + 1); }
function prevSlide() { showSlide(currentSlide - 1); }

function startAuto() {
    clearInterval(slideTimer);
    slideTimer = setInterval(nextSlide, 3000);
}

if (slides.length) {
    showSlide(0);
    startAuto();
    document.querySelector('.slider-btn.next')?.addEventListener('click', () => { nextSlide(); startAuto(); });
    document.querySelector('.slider-btn.prev')?.addEventListener('click', () => { prevSlide(); startAuto(); });
    dots.forEach((d, i) => d.addEventListener('click', () => { showSlide(i); startAuto(); }));
}

