---
title: "Ego4Wrist: What the Wrist Sees from Egocentric Videos"
collection: publications
category: manuscripts
permalink: /publication/kaichiarXiv26
excerpt: 'We propose Ego4Wrist, a video diffusion framework that synthesizes human wrist-view videos from head-mounted egocentric recordings using reconstructed scene geometry, hand-object interaction cues, and a geometry-aware 4D rotary position embedding, providing scalable wrist-view supervision for robot manipulation policies.'
thumbnail: 'kaichiarxiv26.png'
authors: 'T. Kaichi, <b><u>D. Yashima</u></b>, R. Watanabe, K. Seno, K. Sugiura, and J. Ichnowski'
date: 2026-12-22
venue: 'Preprint'
paperurl: 'https://arxiv.org/abs/2612.37306'
projecturl: 'https://ego4wrist.github.io/'
# codeurl: ''
# blogposturl: ''
citation: 'T. Kaichi, D. Yashima, R. Watanabe, K. Seno, K. Sugiura, and J. Ichnowski, "Ego4Wrist: What the Wrist Sees from Egocentric Videos", arXiv, 2026.'
---

Wrist-mounted observations provide detailed visual information about hand-object interactions and are widely used in robot manipulation policies. However, despite the growing availability of human egocentric videos for manipulation learning, most are captured from head-mounted cameras, leaving wrist-view videos comparatively scarce. To address this gap, we propose Ego4Wrist, a framework that leverages head-mounted egocentric recordings for human wrist-view video synthesis, enabling existing datasets to serve as an additional source of wrist-view training data for robot learning. Ego4Wrist adapts a pretrained video diffusion model by jointly conditioning generation on the input egocentric video, reconstructed scene geometry rendered from the target wrist viewpoint, and hand-object interaction cues. To handle the substantial viewpoint change, we introduce a geometry-aware 4D rotary position embedding that incorporates spatial correspondences between the egocentric and wrist views. Experiments demonstrate that Ego4Wrist generates high-fidelity wrist-view videos that preserve fine-grained hand-object interactions. Furthermore, we find that augmenting robot policy training with the generated videos improves action prediction accuracy and downstream task success, highlighting the potential of leveraging large-scale egocentric video datasets for wrist-view supervision.
